import { z } from 'zod';
import { eq, like, and, or, count, asc, desc, sql, type AnyColumn } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { router, publicProcedure, authedProcedure, adminProcedure } from '../trpc.js';
import { db } from '../../db/connection.js';
import {
  talents,
  profileExperiences,
  profileEducation,
  profileProjects,
  profileCertifications,
  profileLinks,
} from '../../db/schema.js';
import { canViewProfileSection, publicProfileIdentity } from '../lib/profileVisibility.js';
import { createProfileImageSources, uploadProfileImage, type ProfileImageKind } from '../lib/profileStorage.js';
import { consumeProfileUpload } from '../lib/uploadRateLimit.js';
import { env } from '../lib/env.js';

const visibilitySchema = z.enum(['public', 'signed_in', 'private']);
const httpUrl = z.string().max(500).refine((value) => {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'http:' || protocol === 'https:';
  } catch { return false; }
}, 'Only http and https links are allowed');
const commonItem = {
  visibility: visibilitySchema.default('private'),
  displayOrder: z.number().int().min(0).max(1000).default(0),
  featured: z.boolean().default(false),
};
const profileItemInput = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('experience'), title: z.string().min(1).max(180), organisation: z.string().min(1).max(255), description: z.string().max(5000).nullable().optional(), startDate: z.string().date().nullable().optional(), endDate: z.string().date().nullable().optional(), current: z.boolean().default(false), ...commonItem }),
  z.object({ kind: z.literal('education'), institution: z.string().min(1).max(255), qualification: z.string().min(1).max(255), fieldOfStudy: z.string().max(255).nullable().optional(), startDate: z.string().date().nullable().optional(), endDate: z.string().date().nullable().optional(), ...commonItem }),
  z.object({ kind: z.literal('project'), title: z.string().min(1).max(255), description: z.string().max(5000).nullable().optional(), projectUrl: httpUrl.nullable().optional(), startedAt: z.string().date().nullable().optional(), completedAt: z.string().date().nullable().optional(), ...commonItem }),
  z.object({ kind: z.literal('certification'), name: z.string().min(1).max(255), issuer: z.string().max(255).nullable().optional(), issuedAt: z.string().date().nullable().optional(), expiresAt: z.string().date().nullable().optional(), credentialUrl: httpUrl.nullable().optional(), ...commonItem }),
  z.object({ kind: z.literal('link'), label: z.string().min(1).max(120), url: httpUrl, ...commonItem }),
]);

async function ownTalent(userId: string) {
  const [profile] = await db.select({ id: talents.id }).from(talents).where(eq(talents.userId, userId)).limit(1);
  if (!profile) throw new TRPCError({ code: 'NOT_FOUND', message: 'Create your profile first' });
  return profile;
}

async function signedProfileImage(key: string | null, kind: ProfileImageKind) {
  if (!key || !env.SUPABASE_SECRET_KEY) return { url: null, sources: [] };
  try {
    const sources = await createProfileImageSources(key, kind, {
      supabaseUrl: env.SUPABASE_URL,
      secretKey: env.SUPABASE_SECRET_KEY,
    });
    return { url: sources.at(-1)?.url ?? null, sources };
  } catch (error) {
    console.warn(JSON.stringify({
      event: 'profile.image.url_failed',
      reason: error instanceof TRPCError ? error.code : 'UNKNOWN',
    }));
    return { url: null, sources: [] };
  }
}

function visibleItemWhere(talentIdColumn: AnyColumn, visibilityColumn: AnyColumn, talentId: string, signedIn: boolean) {
  return and(
    eq(talentIdColumn, talentId),
    signedIn
      ? or(eq(visibilityColumn, 'public'), eq(visibilityColumn, 'signed_in'))
      : eq(visibilityColumn, 'public'),
  );
}

function visibleProfileItems<T extends { visibility: 'public' | 'signed_in' | 'private' }>(
  rows: T[],
  viewerUserId: string | null,
  profileOwnerUserId: string,
) {
  return rows
    .filter((row) => canViewProfileSection(row.visibility, viewerUserId, profileOwnerUserId));
}

function emitProfileEvent(event: string, actorUserId: string, metadata: Record<string, unknown>) {
  console.info(JSON.stringify({
    event,
    correlationId: crypto.randomUUID(),
    actorUserId,
    ...metadata,
  }));
}

export const talentRouter = router({
  list: publicProcedure
    .input(
      z
        .object({
          search: z.string().optional(),
          category: z.string().optional(),
          page: z.number().min(1).default(1),
          limit: z.number().min(1).max(100).default(12),
        })
        .optional()
    )
    .query(async ({ input, ctx }) => {
      const page = input?.page ?? 1;
      const limit = input?.limit ?? 12;
      const search = input?.search;
      const category = input?.category;
      const offset = (page - 1) * limit;
      const viewerUserId = ctx.user?.userId ?? null;

      const conditions = [
        viewerUserId
          ? or(
              eq(talents.profileVisibility, 'public' as const),
              eq(talents.profileVisibility, 'signed_in' as const),
            )!
          : eq(talents.profileVisibility, 'public' as const),
        viewerUserId
          ? or(
              eq(talents.basicsVisibility, 'public' as const),
              eq(talents.basicsVisibility, 'signed_in' as const),
            )!
          : eq(talents.basicsVisibility, 'public' as const),
      ];
      if (search) {
        conditions.push(like(talents.name, `%${search}%`));
      }
      if (category) {
        // Compatibility for older directory clients: the legacy category
        // filter now targets the person's preserved title rather than a
        // retired free-text category column.
        conditions.push(eq(talents.selfDescribedTitle, category));
      }

      const whereClause = and(...conditions);

      const [rows, totalResult] = await Promise.all([
        db
          .select()
          .from(talents)
          .where(whereClause)
          .limit(limit)
          .offset(offset)
          .orderBy(talents.createdAt),
        db
          .select({ value: count() })
          .from(talents)
          .where(whereClause),
      ]);

      const total = totalResult[0]?.value ?? 0;
      const pages = Math.ceil(total / limit);

      return {
        talents: rows
          .map((profile) => publicProfileIdentity(profile, viewerUserId))
          .filter((profile): profile is NonNullable<typeof profile> => profile !== null),
        total,
        pages,
      };
    }),

  getById: publicProcedure
    .input(z.object({ id: z.string().uuid(), previewAsPublic: z.boolean().default(false) }))
    .query(async ({ input, ctx }) => {
      const rows = await db
        .select()
        .from(talents)
        .where(eq(talents.id, input.id))
        .limit(1);

      if (rows.length === 0) {
        return null;
      }

      const profile = rows[0];
      const authenticatedViewerUserId = ctx.user?.userId ?? null;
      const isAuthenticatedOwner = authenticatedViewerUserId === profile.userId;
      const viewerUserId = input.previewAsPublic && isAuthenticatedOwner
        ? null
        : authenticatedViewerUserId;
      if (!canViewProfileSection(profile.profileVisibility, viewerUserId, profile.userId)) {
        return null;
      }
      const identity = publicProfileIdentity(profile, viewerUserId);
      if (!identity) return null;
      const isOwner = viewerUserId === profile.userId;

      const [experience, education, projects, certifications, links, photoImage, coverImage] = await Promise.all([
        canViewProfileSection(profile.experienceVisibility, viewerUserId, profile.userId)
          ? db.select().from(profileExperiences).where(isOwner ? eq(profileExperiences.talentId, profile.id) : visibleItemWhere(profileExperiences.talentId, profileExperiences.visibility, profile.id, viewerUserId !== null)).orderBy(asc(profileExperiences.displayOrder))
          : [],
        canViewProfileSection(profile.educationVisibility, viewerUserId, profile.userId)
          ? db.select().from(profileEducation).where(isOwner ? eq(profileEducation.talentId, profile.id) : visibleItemWhere(profileEducation.talentId, profileEducation.visibility, profile.id, viewerUserId !== null)).orderBy(asc(profileEducation.displayOrder))
          : [],
        canViewProfileSection(profile.projectsVisibility, viewerUserId, profile.userId)
          ? db.select().from(profileProjects).where(isOwner ? eq(profileProjects.talentId, profile.id) : visibleItemWhere(profileProjects.talentId, profileProjects.visibility, profile.id, viewerUserId !== null)).orderBy(desc(profileProjects.featured), asc(profileProjects.displayOrder))
          : [],
        canViewProfileSection(profile.certificationsVisibility, viewerUserId, profile.userId)
          ? db.select().from(profileCertifications).where(isOwner ? eq(profileCertifications.talentId, profile.id) : visibleItemWhere(profileCertifications.talentId, profileCertifications.visibility, profile.id, viewerUserId !== null)).orderBy(asc(profileCertifications.displayOrder))
          : [],
        canViewProfileSection(profile.linksVisibility, viewerUserId, profile.userId)
          ? db.select().from(profileLinks).where(isOwner ? eq(profileLinks.talentId, profile.id) : visibleItemWhere(profileLinks.talentId, profileLinks.visibility, profile.id, viewerUserId !== null)).orderBy(desc(profileLinks.featured), asc(profileLinks.displayOrder))
          : [],
        signedProfileImage(profile.photoKey, 'photo'),
        signedProfileImage(profile.coverImageKey, 'cover'),
      ]);

      return {
        ...identity,
        photoUrl: photoImage.url,
        photoSources: photoImage.sources,
        coverImageUrl: coverImage.url,
        coverImageSources: coverImage.sources,
        experience: visibleProfileItems(experience, viewerUserId, profile.userId).map((item) => ({ title: item.title, organisation: item.organisation, description: item.description, startDate: item.startDate, endDate: item.endDate, current: item.current, featured: item.featured, claimState: item.claimState })),
        education: visibleProfileItems(education, viewerUserId, profile.userId).map((item) => ({ institution: item.institution, qualification: item.qualification, fieldOfStudy: item.fieldOfStudy, startDate: item.startDate, endDate: item.endDate, featured: item.featured, claimState: item.claimState })),
        projects: visibleProfileItems(projects, viewerUserId, profile.userId).sort((a, b) => Number(b.featured) - Number(a.featured)).map((item) => ({ title: item.title, description: item.description, projectUrl: item.projectUrl, startedAt: item.startedAt, completedAt: item.completedAt, featured: item.featured, claimState: item.claimState })),
        certifications: visibleProfileItems(certifications, viewerUserId, profile.userId).map((item) => ({ name: item.name, issuer: item.issuer, issuedAt: item.issuedAt, expiresAt: item.expiresAt, credentialUrl: item.credentialUrl, featured: item.featured, claimState: item.claimState })),
        links: visibleProfileItems(links, viewerUserId, profile.userId).sort((a, b) => Number(b.featured) - Number(a.featured)).map((item) => ({ label: item.label, url: item.url, featured: item.featured, claimState: item.claimState })),
      };
    }),

  getOwnProfile: authedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select()
      .from(talents)
      .where(eq(talents.userId, ctx.user.userId))
      .limit(1);

    if (!rows[0]) return null;
    const profile = rows[0];
    const [experience, education, projects, certifications, links, photoImage, coverImage] = await Promise.all([
      db.select().from(profileExperiences).where(eq(profileExperiences.talentId, profile.id)).orderBy(asc(profileExperiences.displayOrder)),
      db.select().from(profileEducation).where(eq(profileEducation.talentId, profile.id)).orderBy(asc(profileEducation.displayOrder)),
      db.select().from(profileProjects).where(eq(profileProjects.talentId, profile.id)).orderBy(desc(profileProjects.featured), asc(profileProjects.displayOrder)),
      db.select().from(profileCertifications).where(eq(profileCertifications.talentId, profile.id)).orderBy(asc(profileCertifications.displayOrder)),
      db.select().from(profileLinks).where(eq(profileLinks.talentId, profile.id)).orderBy(desc(profileLinks.featured), asc(profileLinks.displayOrder)),
      signedProfileImage(profile.photoKey, 'photo'),
      signedProfileImage(profile.coverImageKey, 'cover'),
    ]);
    return { ...profile, photoUrl: photoImage.url, photoSources: photoImage.sources, coverImageUrl: coverImage.url, coverImageSources: coverImage.sources, experience, education, projects, certifications, links };
  }),

  create: authedProcedure
    .input(
      z.object({
        name: z.string().trim().min(1).max(255),
        bio: z.string().trim().min(1).max(5000),
        category: z.string().min(1).nullable().optional(),
        skills: z.array(z.string().trim().min(1).max(120)).max(30),
        location: z.string().trim().min(1).max(255),
        headline: z.string().max(180).optional(),
        about: z.string().max(5000).optional(),
        careerRoleId: z.string().uuid().nullable().optional(),
        selfDescribedTitle: z.string().max(180).nullable().optional(),
        profileVisibility: z.enum(['public', 'signed_in', 'private']).default('private'),
        basicsVisibility: z.enum(['public', 'signed_in', 'private']).default('private'),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const compatibleTitle = input.selfDescribedTitle !== undefined
        ? input.selfDescribedTitle
        : input.category ?? null;
      const [newTalent] = await db
        .insert(talents)
        .values({
          userId: ctx.user.userId,
          name: input.name,
          bio: input.bio,
          skills: input.skills,
          location: input.location,
          headline: input.headline,
          about: input.about,
          careerRoleId: input.careerRoleId,
          selfDescribedTitle: compatibleTitle,
          profileVisibility: input.profileVisibility,
          basicsVisibility: input.basicsVisibility,
        })
        .returning();

      return newTalent;
    }),

  update: authedProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        name: z.string().trim().min(1).max(255).optional(),
        bio: z.string().trim().min(1).max(5000).optional(),
        category: z.string().min(1).nullable().optional(),
        skills: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
        location: z.string().trim().min(1).max(255).optional(),
        headline: z.string().max(180).nullable().optional(),
        about: z.string().max(5000).nullable().optional(),
        careerRoleId: z.string().uuid().nullable().optional(),
        selfDescribedTitle: z.string().max(180).nullable().optional(),
        profileVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        basicsVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        experienceVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        educationVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        projectsVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        certificationsVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
        linksVisibility: z.enum(['public', 'signed_in', 'private']).optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, category, ...updates } = input;
      const compatibleUpdates = {
        ...updates,
        ...(category !== undefined && updates.selfDescribedTitle === undefined
          ? { selfDescribedTitle: category }
          : {}),
      };

      const existing = await db
        .select()
        .from(talents)
        .where(eq(talents.id, id))
        .limit(1);

      if (existing.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Talent not found' });
      }

      // This registered procedure is updateOwnProfile: administrators do not
      // inherit the right to rewrite another person's professional identity.
      if (existing[0].userId !== ctx.user.userId) {
        throw new TRPCError({ code: 'FORBIDDEN' });
      }

      const [updated] = await db
        .update(talents)
        .set({
          ...compatibleUpdates,
          skills: compatibleUpdates.skills ?? existing[0].skills,
          updatedAt: new Date(),
        })
        .where(eq(talents.id, id))
        .returning();

      const visibilityFields = Object.entries(compatibleUpdates).filter(([key]) => key.endsWith('Visibility'));
      for (const [section, level] of visibilityFields) {
        emitProfileEvent('profile.visibility.changed', ctx.user.userId, { section, level });
      }
      if (Object.keys(compatibleUpdates).some((key) => !key.endsWith('Visibility'))) {
        emitProfileEvent('profile.section.updated', ctx.user.userId, { section: 'basics' });
      }

      return updated;
    }),

  addItem: authedProcedure
    .input(profileItemInput)
    .mutation(async ({ ctx, input }) => {
      const profile = await ownTalent(ctx.user.userId);
      const shared = { talentId: profile.id, ownerUserId: ctx.user.userId, visibility: input.visibility, displayOrder: input.displayOrder, featured: input.featured };
      switch (input.kind) {
        case 'experience': {
          const { kind: _kind, ...values } = input;
          const [row] = await db.insert(profileExperiences).values({ ...shared, ...values }).returning();
          emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'added' }); return row;
        }
        case 'education': {
          const { kind: _kind, ...values } = input;
          const [row] = await db.insert(profileEducation).values({ ...shared, ...values }).returning();
          emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'added' }); return row;
        }
        case 'project': {
          const { kind: _kind, ...values } = input;
          const [row] = await db.insert(profileProjects).values({ ...shared, ...values }).returning();
          emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'added' }); return row;
        }
        case 'certification': {
          const { kind: _kind, ...values } = input;
          const [row] = await db.insert(profileCertifications).values({ ...shared, ...values }).returning();
          emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'added' }); return row;
        }
        case 'link': {
          const { kind: _kind, ...values } = input;
          const [row] = await db.insert(profileLinks).values({ ...shared, ...values }).returning();
          emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'added' }); return row;
        }
      }
    }),

  updateItem: authedProcedure
    .input(z.object({
      kind: z.enum(['experience', 'education', 'project', 'certification', 'link']),
      id: z.string().uuid(),
      visibility: visibilitySchema.optional(),
      featured: z.boolean().optional(),
    }).refine((input) => input.visibility !== undefined || input.featured !== undefined, 'No profile item change supplied'))
    .mutation(async ({ ctx, input }) => {
      const changes = { visibility: input.visibility, featured: input.featured, updatedAt: new Date() };
      const whereOwner = (idColumn: AnyColumn, ownerColumn: AnyColumn) => and(eq(idColumn, input.id), eq(ownerColumn, ctx.user.userId));
      const rows = input.kind === 'experience'
        ? await db.update(profileExperiences).set(changes).where(whereOwner(profileExperiences.id, profileExperiences.ownerUserId)).returning({ id: profileExperiences.id })
        : input.kind === 'education'
          ? await db.update(profileEducation).set(changes).where(whereOwner(profileEducation.id, profileEducation.ownerUserId)).returning({ id: profileEducation.id })
          : input.kind === 'project'
            ? await db.update(profileProjects).set(changes).where(whereOwner(profileProjects.id, profileProjects.ownerUserId)).returning({ id: profileProjects.id })
            : input.kind === 'certification'
              ? await db.update(profileCertifications).set(changes).where(whereOwner(profileCertifications.id, profileCertifications.ownerUserId)).returning({ id: profileCertifications.id })
              : await db.update(profileLinks).set(changes).where(whereOwner(profileLinks.id, profileLinks.ownerUserId)).returning({ id: profileLinks.id });
      if (!rows[0]) throw new TRPCError({ code: 'NOT_FOUND' });
      if (input.visibility !== undefined) emitProfileEvent('profile.visibility.changed', ctx.user.userId, { section: input.kind, level: input.visibility });
      if (input.featured !== undefined) emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'featured_changed' });
      return { success: true };
    }),

  deleteItem: authedProcedure
    .input(z.object({ kind: z.enum(['experience', 'education', 'project', 'certification', 'link']), id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const tableName = input.kind === 'experience' ? 'profile_experiences'
        : input.kind === 'education' ? 'profile_education'
        : input.kind === 'project' ? 'profile_projects'
        : input.kind === 'certification' ? 'profile_certifications'
        : 'profile_links';
      const result = await db.execute<{ deleted: boolean }>(sql`
        select public.delete_owned_profile_item(${tableName}, ${input.id}::uuid, ${ctx.user.userId}::uuid) as deleted
      `);
      if (!result.rows[0]?.deleted) throw new TRPCError({ code: 'NOT_FOUND' });
      emitProfileEvent('profile.section.updated', ctx.user.userId, { section: input.kind, action: 'deleted' });
      return { success: true };
    }),

  uploadImage: authedProcedure
    .input(z.object({
      kind: z.enum(['photo', 'cover']),
      contentType: z.enum(['image/jpeg', 'image/png']),
      base64: z.string().min(4).max(4_200_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    }))
    .mutation(async ({ ctx, input }) => {
      await consumeProfileUpload(ctx.user.userId);
      const profile = await ownTalent(ctx.user.userId);
      const bytes = Uint8Array.from(Buffer.from(input.base64, 'base64'));
      const stored = await uploadProfileImage(
        { profileId: profile.id, kind: input.kind, bytes, declaredType: input.contentType },
        { supabaseUrl: env.SUPABASE_URL, secretKey: env.SUPABASE_SECRET_KEY },
      );
      await db.update(talents).set({
        [input.kind === 'photo' ? 'photoKey' : 'coverImageKey']: stored.key,
        updatedAt: new Date(),
      }).where(and(eq(talents.id, profile.id), eq(talents.userId, ctx.user.userId)));
      emitProfileEvent('profile.image.uploaded', ctx.user.userId, { type: input.kind, size: stored.size });
      return stored;
    }),

  setSectionVisibility: authedProcedure
    .input(z.object({
      section: z.enum(['experience', 'education', 'projects', 'certifications', 'links']),
      visibility: visibilitySchema,
    }))
    .mutation(async ({ ctx, input }) => {
      const profile = await ownTalent(ctx.user.userId);
      const column = `${input.section}Visibility` as const;
      const [updated] = await db.update(talents).set({ [column]: input.visibility, updatedAt: new Date() })
        .where(and(eq(talents.id, profile.id), eq(talents.userId, ctx.user.userId)))
        .returning({ id: talents.id });
      if (!updated) throw new TRPCError({ code: 'NOT_FOUND' });
      emitProfileEvent('profile.visibility.changed', ctx.user.userId, { section: input.section, level: input.visibility });
      return { success: true, visibility: input.visibility };
    }),

  delete: adminProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ input }) => {
      await db.delete(talents).where(eq(talents.id, input.id));
      return { success: true };
    }),
});
