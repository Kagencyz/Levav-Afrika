/**
 * Employer search profiles (EMP-002). A verified employer saves what they are looking for and sees only the
 * talent that matches it, with the criteria shown. Every result is discoverable talent (PDR-0035), and contact
 * details are never returned here. Profiles belong to one organisation and are archived, never deleted.
 */
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { employerSearchProfiles } from '../../db/schema.js';
import { requireVerifiedEmployer } from '../lib/access.js';
import { criteriaUsed, runTalentSearch, savedTalentSearchFilters, type TalentSearchFilters } from '../lib/talentSearch.js';
import { authedProcedure, router } from '../trpc.js';

/** Active profiles per organisation. Keeps each organisation's saved searches reviewable. */
export const MAX_ACTIVE_PROFILES = 10;

const profileName = z.string().trim().min(1).max(80);
// A saved profile must name at least one criterion, so it never silently matches all discoverable talent.
const savedFilters = savedTalentSearchFilters;
const profileId = z.string().uuid();

type ProfileRow = typeof employerSearchProfiles.$inferSelect;

function summarise(row: ProfileRow) {
  const parsed = savedFilters.safeParse(row.filters);
  return {
    id: row.id,
    name: row.name,
    active: row.active,
    filters: row.filters,
    criteria: parsed.success ? criteriaUsed(parsed.data) : [],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** The profile, only if it belongs to the caller's organisation. Anything else is reported as not found. */
async function profileForOrganisation(id: string, organizationId: string): Promise<ProfileRow> {
  const [row] = await db
    .select()
    .from(employerSearchProfiles)
    .where(and(eq(employerSearchProfiles.id, id), eq(employerSearchProfiles.organizationId, organizationId)))
    .limit(1);
  if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
  return row;
}

async function activeCount(organizationId: string): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(employerSearchProfiles)
    .where(and(eq(employerSearchProfiles.organizationId, organizationId), eq(employerSearchProfiles.active, true)));
  return Number(row?.total ?? 0);
}

export const employerSearchRouter = router({
  list: authedProcedure.query(async ({ ctx }) => {
    const membership = await requireVerifiedEmployer(ctx.user.userId);
    const rows = await db
      .select()
      .from(employerSearchProfiles)
      .where(eq(employerSearchProfiles.organizationId, membership.organizationId))
      .orderBy(desc(employerSearchProfiles.active), asc(employerSearchProfiles.name));
    return rows.map(summarise);
  }),

  create: authedProcedure
    .input(z.object({ name: profileName, filters: savedFilters }).strict())
    .mutation(async ({ ctx, input }) => {
      const membership = await requireVerifiedEmployer(ctx.user.userId);
      if (await activeCount(membership.organizationId) >= MAX_ACTIVE_PROFILES) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_LIMIT' });
      }
      const [row] = await db
        .insert(employerSearchProfiles)
        .values({
          organizationId: membership.organizationId,
          createdByUserId: ctx.user.userId,
          name: input.name,
          filters: input.filters,
        })
        .returning();
      return summarise(row!);
    }),

  update: authedProcedure
    .input(z.object({
      id: profileId,
      name: profileName.optional(),
      filters: savedFilters.optional(),
      active: z.boolean().optional(),
    }).strict().refine((v) => v.name !== undefined || v.filters !== undefined || v.active !== undefined, {
      message: 'NOTHING_TO_UPDATE',
    }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireVerifiedEmployer(ctx.user.userId);
      const current = await profileForOrganisation(input.id, membership.organizationId);
      if (input.active === true && !current.active && await activeCount(membership.organizationId) >= MAX_ACTIVE_PROFILES) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_LIMIT' });
      }
      const [row] = await db
        .update(employerSearchProfiles)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.filters !== undefined ? { filters: input.filters } : {}),
          ...(input.active !== undefined ? { active: input.active } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(employerSearchProfiles.id, input.id), eq(employerSearchProfiles.organizationId, membership.organizationId)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
      return summarise(row);
    }),

  /** Discoverable talent matching the saved profile. Archived profiles return nothing. */
  matches: authedProcedure
    .input(z.object({ id: profileId, page: z.number().int().min(1).max(200).default(1) }).strict())
    .query(async ({ ctx, input }) => {
      const membership = await requireVerifiedEmployer(ctx.user.userId);
      const profile = await profileForOrganisation(input.id, membership.organizationId);
      if (!profile.active) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_ARCHIVED' });
      // Re-validated on read: a stored row that no longer parses must fail loudly, not match everything.
      const parsed = savedFilters.safeParse(profile.filters);
      if (!parsed.success) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'PROFILE_INVALID' });
      const filters: TalentSearchFilters = parsed.data;
      const result = await runTalentSearch(filters, input.page);
      return { profile: summarise(profile), ...result };
    }),
});
