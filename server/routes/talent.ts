// WP-0701 Be found (PDR-0021). Talent profiles are person-owned (AUTH-003),
// visible only to verified employers and admins, and contact details leave
// the server only after the person accepts a contact request.
import { confirmedAdult, isConfirmedAdult, requireAdult } from '../lib/ageGate.js';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, ilike, inArray, isNull, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import {
  adminAuditLog,
  contactRequests,
  jobApplications,
  jobs,
  organizations,
  educationProofs,
  talentEducation,
  talentExperience,
  pledgeSignatures,
  talents,
  users,
} from '../../db/schema.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';
import { adminProcedure, authedProcedure, publicProcedure, router } from '../trpc.js';
import { employerMembership, requireVerifiedEmployer, talentForUser } from '../lib/access.js';
import { SENIORITIES, ZAMBIA_PROVINCES } from '../lib/jobsCatalog.js';
import { emitEvent } from '../lib/evidence/pipeline.js';
import { scheduleDrain } from '../lib/evidence/drain.js';
import { TALENT_AVAILABILITY, TALENT_LANGUAGES, TALENT_PAGE_SIZE } from '../lib/talentCatalog.js';
import { clearLapsedCertificates, lockCertificates } from '../lib/certificateImage.js';
import { profileRows } from '../lib/cv/profileRows.js';
import { AiLimitError, isAiFailure, withAiGuard } from '../lib/ai/guard.js';
import { briefOpen, readBrief } from '../lib/ai/readBrief.js';
import { matchAiConfig } from '../lib/ai/readMatches.js';
import { isFair } from '../lib/fairBrief.js';
import { needsSchema, talentFit } from '../lib/talentFit.js';
import { approvedPhotoSha, photoUrlOrNull } from '../lib/talentPhoto.js';

const optionalText = (max: number) =>
  z.string().trim().max(max).optional().transform((value) => (value ? value : undefined));
const httpsUrl = z.string().trim().url().max(1000).refine((v) => /^https?:\/\//i.test(v), 'INVALID_LINK');
const phone = z.string().trim().regex(/^\+?[0-9][0-9 ]{7,18}$/, 'INVALID_PHONE');
const year = z.number().int().min(1950).max(2100);

const profileInput = z.object({
  name: z.string().trim().min(2).max(255),
  headline: z.string().trim().min(3).max(160),
  bio: optionalText(4000),
  province: z.enum(ZAMBIA_PROVINCES),
  town: optionalText(120),
  roleId: z.string().uuid().optional(),
  seniority: z.enum(SENIORITIES).optional(),
  skills: z.array(z.string().trim().min(1).max(60)).max(30).default([]),
  languages: z.array(z.enum(TALENT_LANGUAGES)).max(12).default([]),
  availability: z.enum(TALENT_AVAILABILITY),
  expectedPayMin: z.number().int().min(0).max(10_000_000).optional(),
  cvLink: httpsUrl.optional(),
  phone: phone.optional(),
  openToEmployers: z.boolean(),
});

const experienceInput = z
  .object({
    id: z.string().uuid().optional(),
    title: z.string().trim().min(2).max(160),
    organisationName: z.string().trim().min(2).max(200),
    startYear: year,
    endYear: year.optional(),
    isCurrent: z.boolean().default(false),
    description: optionalText(2000),
  })
  .refine((v) => v.isCurrent || v.endYear === undefined || v.endYear >= v.startYear, {
    message: 'END_BEFORE_START',
    path: ['endYear'],
  });

const educationInput = z
  .object({
    id: z.string().uuid().optional(),
    institution: z.string().trim().min(2).max(200),
    qualification: z.string().trim().min(2).max(200),
    fieldOfStudy: optionalText(160),
    startYear: year.optional(),
    endYear: year.optional(),
  })
  .refine((v) => !v.startYear || !v.endYear || v.endYear >= v.startYear, {
    message: 'END_BEFORE_START',
    path: ['endYear'],
  });

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

function isUniqueViolation(error: unknown) {
  return [error, (error as { cause?: unknown })?.cause].some((e) => (e as { code?: string } | undefined)?.code === '23505');
}

/** The person's work context at the moment of a claim, kept on the evidence (contract §3). */
async function workContextFor(runner: Pick<typeof db, 'select'>, talentId: string) {
  const [row] = await runner
    .select({ roleId: talents.roleId, seniority: talents.seniority, province: talents.province, headline: talents.headline })
    .from(talents)
    .where(eq(talents.id, talentId))
    .limit(1);
  return row ?? {};
}

async function requireOwnTalent(userId: string) {
  const talent = await talentForUser(userId);
  if (!talent) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_REQUIRED' });
  return talent;
}

/** Fields a verified employer may see. Never phone, email or user id. */
const employerCardColumns = {
  id: talents.id,
  name: talents.name,
  headline: talents.headline,
  province: talents.province,
  town: talents.town,
  seniority: talents.seniority,
  skills: talents.skills,
  languages: talents.languages,
  availability: talents.availability,
  expectedPayMin: talents.expectedPayMin,
  updatedAt: talents.updatedAt,
};

/** Descriptions one person may have read in a day. Matching an edited list again is free. */
const BRIEFS_PER_DAY = 20;
/** Profiles compared for one list. Well above today's total; the newest first if it is ever passed. */
const COMPARE_LIMIT = 1000;
const BRIEF_RESULTS = 12;

const discoverable = and(eq(talents.vettingStatus, 'vetted'), eq(talents.openToEmployers, true), confirmedAdult(talents.userId)) as SQL;

export const talentRouter = router({
  // ───────── The member's own profile ─────────

  getOwnProfile: authedProcedure.query(async ({ ctx }) => {
    const [profile] = await db.select().from(talents).where(eq(talents.userId, ctx.user.userId)).limit(1);
    if (!profile) return null;
    const { userId: _userId, vettedByUserId: _vettedBy, ...own } = profile;
    return { ...own, ...(await profileRows(profile.id)) };
  }),

  saveOwnProfile: authedProcedure.input(profileInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const values = {
      name: input.name,
      headline: input.headline,
      bio: input.bio ?? null,
      province: input.province,
      town: input.town ?? null,
      location: [input.town, input.province].filter(Boolean).join(', '),
      roleId: input.roleId ?? null,
      seniority: input.seniority ?? null,
      skills: [...new Set(input.skills)],
      languages: [...new Set(input.languages)],
      availability: input.availability,
      expectedPayMin: input.expectedPayMin ?? null,
      cvLink: input.cvLink ?? null,
      phone: input.phone ?? null,
      openToEmployers: input.openToEmployers,
      updatedAt: new Date(),
    };
    const [existing] = await db
      .select({ name: talents.name, phone: talents.phone, vettingStatus: talents.vettingStatus })
      .from(talents)
      .where(eq(talents.userId, ctx.user.userId))
      .limit(1);
    // PDR-0032: a talent profile is set up only after the Levav Pledge (current version).
    if (!existing) {
      const [signed] = await db
        .select({ id: pledgeSignatures.id })
        .from(pledgeSignatures)
        .where(and(eq(pledgeSignatures.userId, ctx.user.userId), eq(pledgeSignatures.version, PLEDGE_VERSION)))
        .limit(1);
      if (!signed) throw new TRPCError({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
    }
    // A vetted identity cannot be swapped out: a new name or phone goes back for vetting.
    const identityChanged = existing?.vettingStatus === 'vetted'
      && (existing.name !== values.name || (existing.phone ?? null) !== values.phone);
    const set = identityChanged ? { ...values, vettingStatus: 'pending' as const, submittedAt: new Date(), vettedAt: null } : values;
    return db.transaction(async (tx) => {
      await lockCertificates(tx, ctx.user.userId);
      const [row] = await tx
        .insert(talents)
        .values({ userId: ctx.user.userId, ...values })
        .onConflictDoUpdate({ target: talents.userId, set })
        .returning({ id: talents.id, vettingStatus: talents.vettingStatus });
      if (existing && existing.name !== values.name) await clearLapsedCertificates(tx, ctx.user.userId);
      return row;
    });
  }),

  /** PDR-0056: the member's main letter. Empty text removes it. */
  saveMainLetter: authedProcedure
    .input(z.object({ text: z.string().max(3000).transform((text) => text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim()).pipe(z.string().refine((text) => text.length === 0 || text.length >= 80, 'LETTER_TOO_SHORT')) }).strict())
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const [row] = await db.update(talents).set({ mainLetter: input.text || null }).where(eq(talents.userId, ctx.user.userId)).returning({ mainLetter: talents.mainLetter });
      if (!row) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_REQUIRED' });
      return row;
    }),

  saveExperience: authedProcedure.input(experienceInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const talent = await requireOwnTalent(ctx.user.userId);
    const now = new Date();
    const values = {
      title: input.title,
      organisationName: input.organisationName,
      startYear: input.startYear,
      endYear: input.isCurrent ? null : (input.endYear ?? null),
      isCurrent: input.isCurrent,
      description: input.description ?? null,
      updatedAt: now,
    };
    const row = await db.transaction(async (tx) => {
      let saved: { id: string } | undefined;
      if (input.id) {
        [saved] = await tx
          .update(talentExperience)
          .set(values)
          .where(and(eq(talentExperience.id, input.id), eq(talentExperience.talentId, talent.id), isNull(talentExperience.archivedAt)))
          .returning({ id: talentExperience.id });
        if (!saved) throw new TRPCError({ code: 'NOT_FOUND' });
      } else {
        [saved] = await tx.insert(talentExperience).values({ talentId: talent.id, ...values }).returning({ id: talentExperience.id });
      }
      // The claim is recorded as self-declared (E0) evidence (WP-0202).
      await emitEvent(tx, {
        eventType: 'profile.experience.saved',
        subjectUserId: ctx.user.userId,
        payload: {
          sourceRef: `talent_experience:${saved!.id}`,
          occurredAt: now.toISOString(),
          workContext: await workContextFor(tx, talent.id),
          claim: { title: values.title, organisationName: values.organisationName, startYear: values.startYear, endYear: values.endYear, isCurrent: values.isCurrent, description: values.description },
        },
        idempotencyKey: `profile.experience.saved:${saved!.id}:${now.getTime()}`,
      });
      return saved!;
    });
    scheduleDrain();
    return row;
  }),

  archiveExperience: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const talent = await requireOwnTalent(ctx.user.userId);
    const row = await db.transaction(async (tx) => {
      const [archived] = await tx
        .update(talentExperience)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(talentExperience.id, input.id), eq(talentExperience.talentId, talent.id)))
        .returning({ id: talentExperience.id });
      if (!archived) throw new TRPCError({ code: 'NOT_FOUND' });
      await emitEvent(tx, {
        eventType: 'profile.experience.archived',
        subjectUserId: ctx.user.userId,
        payload: { sourceRef: `talent_experience:${archived.id}` },
        idempotencyKey: `profile.experience.archived:${archived.id}:${Date.now()}`,
      });
      return archived;
    });
    scheduleDrain();
    return row;
  }),

  saveEducation: authedProcedure.input(educationInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const talent = await requireOwnTalent(ctx.user.userId);
    const now = new Date();
    const values = {
      institution: input.institution,
      qualification: input.qualification,
      fieldOfStudy: input.fieldOfStudy ?? null,
      startYear: input.startYear ?? null,
      endYear: input.endYear ?? null,
      updatedAt: now,
    };
    const row = await db.transaction(async (tx) => {
      await lockCertificates(tx, ctx.user.userId);
      let saved: { id: string } | undefined;
      if (input.id) {
        [saved] = await tx
          .update(talentEducation)
          .set(values)
          .where(and(eq(talentEducation.id, input.id), eq(talentEducation.talentId, talent.id), isNull(talentEducation.archivedAt)))
          .returning({ id: talentEducation.id });
        if (!saved) throw new TRPCError({ code: 'NOT_FOUND' });
        await clearLapsedCertificates(tx, ctx.user.userId);
      } else {
        [saved] = await tx.insert(talentEducation).values({ talentId: talent.id, ...values }).returning({ id: talentEducation.id });
      }
      await emitEvent(tx, {
        eventType: 'profile.education.saved',
        subjectUserId: ctx.user.userId,
        payload: {
          sourceRef: `talent_education:${saved!.id}`,
          occurredAt: now.toISOString(),
          workContext: await workContextFor(tx, talent.id),
          claim: { institution: values.institution, qualification: values.qualification, fieldOfStudy: values.fieldOfStudy, startYear: values.startYear, endYear: values.endYear },
        },
        idempotencyKey: `profile.education.saved:${saved!.id}:${now.getTime()}`,
      });
      return saved!;
    });
    scheduleDrain();
    return row;
  }),

  archiveEducation: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const talent = await requireOwnTalent(ctx.user.userId);
    const row = await db.transaction(async (tx) => {
      await lockCertificates(tx, ctx.user.userId);
      const [archived] = await tx
        .update(talentEducation)
        .set({ archivedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(talentEducation.id, input.id), eq(talentEducation.talentId, talent.id)))
        .returning({ id: talentEducation.id });
      if (!archived) throw new TRPCError({ code: 'NOT_FOUND' });
      // The certificate goes with the entry (PDR-0054).
      await tx.update(educationProofs).set({ image: null, sha256: null, status: 'removed', reviewNote: null, reviewedAt: null, reviewedBy: null, updatedAt: new Date() }).where(eq(educationProofs.educationId, archived.id));
      await emitEvent(tx, {
        eventType: 'profile.education.archived',
        subjectUserId: ctx.user.userId,
        payload: { sourceRef: `talent_education:${archived.id}` },
        idempotencyKey: `profile.education.archived:${archived.id}:${Date.now()}`,
      });
      return archived;
    });
    scheduleDrain();
    return row;
  }),

  /** Ask Levav to vet the profile. Minimum: name, headline, province, phone, 3 skills, 1 experience or education. */
  submitForVetting: authedProcedure.mutation(async ({ ctx }) => {
    await requireAdult(ctx.user.userId);
    const [profile] = await db.select().from(talents).where(eq(talents.userId, ctx.user.userId)).limit(1);
    if (!profile) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_REQUIRED' });
    if (profile.vettingStatus === 'pending' || profile.vettingStatus === 'vetted') {
      return { status: profile.vettingStatus };
    }
    const { experience, education } = await profileRows(profile.id);
    const missing: string[] = [];
    if (!profile.headline) missing.push('headline');
    if (!profile.province) missing.push('province');
    if (!profile.phone) missing.push('phone');
    if ((profile.skills ?? []).length < 3) missing.push('skills');
    if (experience.length + education.length === 0) missing.push('experience');
    if (missing.length) {
      throw new TRPCError({ code: 'PRECONDITION_FAILED', message: `INCOMPLETE:${missing.join(',')}` });
    }
    await db
      .update(talents)
      .set({ vettingStatus: 'pending', submittedAt: new Date(), vettingNote: null, updatedAt: new Date() })
      .where(eq(talents.id, profile.id));
    return { status: 'pending' as const };
  }),

  incomingContactRequests: authedProcedure.query(async ({ ctx }) => {
    const talent = await talentForUser(ctx.user.userId);
    if (!talent) return [];
    return db
      .select({
        id: contactRequests.id,
        message: contactRequests.message,
        status: contactRequests.status,
        createdAt: contactRequests.createdAt,
        organizationName: organizations.name,
        organizationVerified: sql<boolean>`${organizations.verificationStatus} = 'verified'`,
        jobId: jobs.id,
        jobTitle: jobs.title,
      })
      .from(contactRequests)
      .innerJoin(organizations, eq(organizations.id, contactRequests.organizationId))
      .leftJoin(jobs, eq(jobs.id, contactRequests.jobId))
      .where(eq(contactRequests.talentId, talent.id))
      .orderBy(desc(contactRequests.createdAt));
  }),

  respondToContactRequest: authedProcedure
    .input(z.object({ id: z.string().uuid(), accept: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const talent = await requireOwnTalent(ctx.user.userId);
      const [row] = await db
        .update(contactRequests)
        .set({ status: input.accept ? 'accepted' : 'declined', respondedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(contactRequests.id, input.id), eq(contactRequests.talentId, talent.id), eq(contactRequests.status, 'pending')))
        .returning({ id: contactRequests.id, status: contactRequests.status });
      // Same answer for missing, someone else's, or already answered.
      if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
      return row;
    }),

  // ───────── Verified employers ─────────

  search: authedProcedure
    .input(z.object({
      q: z.string().trim().max(120).optional(),
      provinces: z.array(z.enum(ZAMBIA_PROVINCES)).max(10).optional(),
      seniorities: z.array(z.enum(SENIORITIES)).max(5).optional(),
      availability: z.array(z.enum(TALENT_AVAILABILITY)).max(4).optional(),
      languages: z.array(z.enum(TALENT_LANGUAGES)).max(12).optional(),
      page: z.number().int().min(1).max(200).default(1),
    }).default({}))
    .query(async ({ ctx, input }) => {
      if (ctx.user.accessLevel !== 'admin') await requireVerifiedEmployer(ctx.user.userId);
      const conditions: SQL[] = [discoverable];
      if (input.q) {
        const term = `%${escapeLike(input.q)}%`;
        conditions.push(or(
          ilike(talents.name, term),
          ilike(talents.headline, term),
          ilike(talents.town, term),
          sql`${talents.skills}::text ILIKE ${term}`,
        ) as SQL);
      }
      if (input.provinces?.length) conditions.push(inArray(talents.province, input.provinces));
      if (input.seniorities?.length) conditions.push(inArray(talents.seniority, input.seniorities));
      if (input.availability?.length) conditions.push(inArray(talents.availability, input.availability));
      if (input.languages?.length) {
        // Any of the chosen languages; values are bound parameters.
        conditions.push(sql`${talents.languages} ?| ARRAY[${sql.join(input.languages.map((l) => sql`${l}`), sql`, `)}]::text[]`);
      }
      const where = and(...conditions);
      const [rows, totals] = await Promise.all([
        db
          .select({ ...employerCardColumns, photoSha: approvedPhotoSha(talents.id) })
          .from(talents)
          .where(where)
          .orderBy(
            sql`CASE ${talents.availability} WHEN 'now' THEN 0 WHEN 'within_month' THEN 1 WHEN 'open_to_offers' THEN 2 ELSE 3 END`,
            desc(talents.updatedAt),
            asc(talents.id),
          )
          .limit(TALENT_PAGE_SIZE)
          .offset((input.page - 1) * TALENT_PAGE_SIZE),
        db.select({ total: count() }).from(talents).where(where),
      ]);
      // Every row is in the directory and the viewer is a verified employer or admin (PDR-0035).
      const items = rows.map(({ photoSha, ...row }) => ({ ...row, photoUrl: photoUrlOrNull(row.id, photoSha) }));
      return { items, total: Number(totals[0]?.total ?? 0), page: input.page, pageSize: TALENT_PAGE_SIZE };
    }),

  // ── PDR-0072: describe who you need ──

  /** `open` is for the page that explains how Levav uses AI: true only once every verified employer has it. */
  briefStatus: publicProcedure.query(async ({ ctx }) => {
    const open = briefOpen('standard');
    if (!ctx.user || !briefOpen(ctx.user.accessLevel)) return { available: false, open };
    return { available: ctx.user.accessLevel === 'admin' || (await employerMembership(ctx.user.userId))?.verificationStatus === 'verified', open };
  }),

  /** AI turns the employer's words into a list for them to check. It is sent nobody's profile, and nothing is stored. */
  readBrief: authedProcedure.input(z.object({ text: z.string().trim().min(20).max(1500) }).strict()).mutation(async ({ ctx, input }) => {
    if (ctx.user.accessLevel !== 'admin') await requireVerifiedEmployer(ctx.user.userId);
    if (!briefOpen(ctx.user.accessLevel)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    try {
      return await withAiGuard({ userId: ctx.user.userId, feature: 'talent_brief', config: matchAiConfig(), perDay: BRIEFS_PER_DAY, oneAtATime: true }, (options) => readBrief(input.text, options));
    } catch (error) {
      if (error instanceof AiLimitError) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: error.limit === 'busy' || error.limit === 'minute' ? 'BRIEF_BUSY' : 'BRIEF_LIMIT' });
      if (isAiFailure(error)) throw new TRPCError({ code: 'BAD_GATEWAY', message: 'BRIEF_FAILED' });
      throw error;
    }
  }),

  /** Compares the checked list with every profile this employer may already see. No AI. A mutation, so the list is never in a web address or its logs. */
  matchBrief: authedProcedure.input(needsSchema.refine((needs) => needs.titles.length + needs.needs.length > 0, 'EMPTY_LIST').refine((needs) => [...needs.titles, ...needs.needs.flatMap((need) => [need.words, ...need.also])].every(isFair), 'UNFAIR_WORDS'))
    .mutation(async ({ ctx, input }) => {
      if (ctx.user.accessLevel !== 'admin') await requireVerifiedEmployer(ctx.user.userId);
      if (!briefOpen(ctx.user.accessLevel)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const rows = await db.select({ ...employerCardColumns, bio: talents.bio, photoSha: approvedPhotoSha(talents.id) }).from(talents)
        .where(and(discoverable, sql`${talents.availability} is distinct from 'not_looking'`)).orderBy(desc(talents.updatedAt), asc(talents.id)).limit(COMPARE_LIMIT);
      const ids = rows.map((row) => row.id);
      const [work, studies] = ids.length === 0 ? [[], []] : await Promise.all([
        db.select({ talentId: talentExperience.talentId, title: talentExperience.title, description: talentExperience.description, startYear: talentExperience.startYear, endYear: talentExperience.endYear, isCurrent: talentExperience.isCurrent })
          .from(talentExperience).where(and(inArray(talentExperience.talentId, ids), isNull(talentExperience.archivedAt))).orderBy(desc(talentExperience.isCurrent), desc(talentExperience.startYear)),
        db.select({ talentId: talentEducation.talentId, qualification: talentEducation.qualification, fieldOfStudy: talentEducation.fieldOfStudy })
          .from(talentEducation).where(and(inArray(talentEducation.talentId, ids), isNull(talentEducation.archivedAt))),
      ]);
      const thisYear = new Date().getFullYear();
      const found = rows.flatMap(({ photoSha, bio, ...row }) => {
        const fit = talentFit(input, { ...row, bio, skills: row.skills ?? [], languages: row.languages ?? [], experience: work.filter((job) => job.talentId === row.id), education: studies.filter((item) => item.talentId === row.id) }, thisYear);
        return fit ? [{ person: { ...row, photoUrl: photoUrlOrNull(row.id, photoSha) }, fit }] : [];
      }).sort((a, b) => b.fit.weight - a.fit.weight);
      return {
        compared: rows.length, total: found.length,
        people: found.slice(0, BRIEF_RESULTS).map(({ person, fit: { weight: _weight, ...fit } }) => ({ ...person, ...fit })),
      };
    }),

  getForEmployer: authedProcedure.input(z.object({ id: z.string().uuid() })).query(async ({ ctx, input }) => {
    const isAdmin = ctx.user.accessLevel === 'admin';
    const membership = isAdmin ? null : await requireVerifiedEmployer(ctx.user.userId);
    const [profile] = await db
      .select({
        ...employerCardColumns,
        photoSha: approvedPhotoSha(talents.id),
        bio: talents.bio,
        cvLink: talents.cvLink,
        vettingStatus: talents.vettingStatus,
        openToEmployers: talents.openToEmployers,
        phone: talents.phone,
        email: users.email,
        userId: talents.userId,
      })
      .from(talents)
      .innerJoin(users, eq(users.id, talents.userId))
      .where(eq(talents.id, input.id))
      .limit(1);
    if (!profile) throw new TRPCError({ code: 'NOT_FOUND' });
    // An active application shares the profile, and the phone and email given
    // in that application, with that employer only. Withdrawing ends it.
    let application: { phone: string; email: string } | null = null;
    if (membership) {
      const [row] = await db
        .select({ phone: jobApplications.applicantPhone, email: jobApplications.applicantEmail })
        .from(jobApplications)
        .innerJoin(jobs, eq(jobs.id, jobApplications.jobId))
        .where(and(
          eq(jobApplications.userId, profile.userId),
          eq(jobs.organizationId, membership.organizationId),
          notInArray(jobApplications.status, ['withdrawn', 'not_selected']),
        ))
        .orderBy(desc(jobApplications.createdAt))
        .limit(1);
      application = row ?? null;
    }
    const applied = application !== null;
    // Unconfirmed members are hidden from employers, whether listed or applied (PDR-0037).
    const adult = await isConfirmedAdult(profile.userId);
    const discoverableNow = profile.vettingStatus === 'vetted' && profile.openToEmployers && adult;
    if (!isAdmin && !discoverableNow && !(applied && adult)) throw new TRPCError({ code: 'NOT_FOUND' });

    let request: { id: string; status: string } | null = null;
    if (membership) {
      const [latest] = await db
        .select({ id: contactRequests.id, status: contactRequests.status })
        .from(contactRequests)
        .where(and(eq(contactRequests.talentId, profile.id), eq(contactRequests.organizationId, membership.organizationId)))
        .orderBy(desc(contactRequests.createdAt))
        .limit(1);
      request = latest ?? null;
    }
    const { phone: privatePhone, email: privateEmail, vettingStatus, openToEmployers: _o, userId: _u, photoSha, ...rest } = profile;
    const contact = isAdmin || request?.status === 'accepted'
      ? { phone: privatePhone, email: privateEmail }
      : application;
    return {
      ...rest,
      vetted: vettingStatus === 'vetted',
      // The photo follows the directory rule: shown only while the person is listed there (PDR-0035).
      photoUrl: isAdmin || discoverableNow ? photoUrlOrNull(profile.id, photoSha) : null,
      appliedToYou: applied,
      ...(await profileRows(profile.id)),
      contactRequest: request,
      // Contact details leave the server only with the member's consent.
      contact,
    };
  }),

  requestContact: authedProcedure
    .input(z.object({
      talentId: z.string().uuid(),
      message: z.string().trim().min(20).max(1000),
      jobId: z.string().uuid().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireVerifiedEmployer(ctx.user.userId);
      const [talent] = await db
        .select({ id: talents.id })
        .from(talents)
        .where(and(eq(talents.id, input.talentId), discoverable))
        .limit(1);
      if (!talent) throw new TRPCError({ code: 'NOT_FOUND' });
      if (input.jobId) {
        const [job] = await db
          .select({ id: jobs.id })
          .from(jobs)
          .where(and(eq(jobs.id, input.jobId), eq(jobs.organizationId, membership.organizationId)))
          .limit(1);
        if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'NOT_YOUR_JOB' });
      }
      try {
        const [row] = await db
          .insert(contactRequests)
          .values({
            talentId: talent.id,
            organizationId: membership.organizationId,
            requestedByUserId: ctx.user.userId,
            jobId: input.jobId ?? null,
            message: input.message,
          })
          .returning({ id: contactRequests.id, status: contactRequests.status });
        return row;
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'CONTACT_REQUEST_PENDING' });
        }
        throw error;
      }
    }),

  sentContactRequests: authedProcedure.query(async ({ ctx }) => {
    const membership = await requireVerifiedEmployer(ctx.user.userId);
    const rows = await db
      .select({
        id: contactRequests.id,
        status: contactRequests.status,
        message: contactRequests.message,
        createdAt: contactRequests.createdAt,
        respondedAt: contactRequests.respondedAt,
        talentId: talents.id,
        talentName: talents.name,
        talentHeadline: talents.headline,
        phone: talents.phone,
        email: users.email,
      })
      .from(contactRequests)
      .innerJoin(talents, eq(talents.id, contactRequests.talentId))
      .innerJoin(users, eq(users.id, talents.userId))
      .where(and(eq(contactRequests.organizationId, membership.organizationId), confirmedAdult(talents.userId)))
      .orderBy(desc(contactRequests.createdAt));
    return rows.map(({ phone: p, email: e, ...row }) => ({
      ...row,
      contact: row.status === 'accepted' ? { phone: p, email: e } : null,
    }));
  }),

  withdrawContactRequest: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const membership = await requireVerifiedEmployer(ctx.user.userId);
    const [row] = await db
      .update(contactRequests)
      .set({ status: 'withdrawn', updatedAt: new Date() })
      .where(and(
        eq(contactRequests.id, input.id),
        eq(contactRequests.organizationId, membership.organizationId),
        eq(contactRequests.status, 'pending'),
      ))
      .returning({ id: contactRequests.id, status: contactRequests.status });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return row;
  }),

  // ───────── Admin: vetting and organisation verification ─────────

  adminVettingQueue: adminProcedure.query(async () => {
    const pending = await db
      .select({
        id: talents.id,
        name: talents.name,
        headline: talents.headline,
        bio: talents.bio,
        province: talents.province,
        town: talents.town,
        skills: talents.skills,
        phone: talents.phone,
        cvLink: talents.cvLink,
        email: users.email,
        submittedAt: talents.submittedAt,
      })
      .from(talents)
      .innerJoin(users, eq(users.id, talents.userId))
      .where(eq(talents.vettingStatus, 'pending'))
      .orderBy(asc(talents.submittedAt));
    return Promise.all(pending.map(async (row) => ({ ...row, ...(await profileRows(row.id)) })));
  }),

  adminVetTalent: adminProcedure
    .input(z.object({ talentId: z.string().uuid(), decision: z.enum(['vet', 'reject']), note: optionalText(500) }))
    .mutation(async ({ ctx, input }) => {
      return db.transaction(async (tx) => {
        const [row] = await tx
          .update(talents)
          .set(input.decision === 'vet'
            ? { vettingStatus: 'vetted', vettedAt: new Date(), vettedByUserId: ctx.user.userId, vettingNote: null, updatedAt: new Date() }
            : { vettingStatus: 'rejected', vettingNote: input.note ?? null, updatedAt: new Date() })
          .where(and(eq(talents.id, input.talentId), eq(talents.vettingStatus, 'pending')))
          .returning({ id: talents.id, vettingStatus: talents.vettingStatus });
        if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'NO_LONGER_PENDING' });
        await tx.insert(adminAuditLog).values({
          actorUserId: ctx.user.userId,
          action: `talent.${input.decision}`,
          entityType: 'talent',
          entityId: row.id,
          detail: input.note ? { note: input.note } : null,
        });
        return row;
      });
    }),

  adminOrganizationQueue: adminProcedure.query(async () => {
    return db
      .select({
        id: organizations.id,
        name: organizations.name,
        organizationType: organizations.organizationType,
        industry: organizations.industry,
        registrationNumber: organizations.registrationNumber,
        website: organizations.website,
        description: organizations.description,
        city: organizations.city,
        contactName: organizations.contactName,
        contactEmail: organizations.contactEmail,
        contactPhone: organizations.contactPhone,
        verificationStatus: organizations.verificationStatus,
        createdAt: organizations.createdAt,
      })
      .from(organizations)
      .where(and(inArray(organizations.verificationStatus, ['pending', 'in_review']), isNull(organizations.archivedAt)))
      .orderBy(asc(organizations.createdAt));
  }),

  adminReviewOrganization: adminProcedure
    .input(z.object({ organizationId: z.string().uuid(), decision: z.enum(['verify', 'reject']), note: optionalText(500) }))
    .mutation(async ({ ctx, input }) => db.transaction(async (tx) => {
      const [row] = await tx
        .update(organizations)
        .set({ verificationStatus: input.decision === 'verify' ? 'verified' : 'rejected', updatedAt: new Date() })
        .where(and(eq(organizations.id, input.organizationId), inArray(organizations.verificationStatus, ['pending', 'in_review'])))
        .returning({ id: organizations.id, verificationStatus: organizations.verificationStatus });
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'NO_LONGER_PENDING' });
      await tx.insert(adminAuditLog).values({
        actorUserId: ctx.user.userId,
        action: `organization.${input.decision}`,
        entityType: 'organization',
        entityId: row.id,
        detail: input.note ? { note: input.note } : null,
      });
      return row;
    })),
});
