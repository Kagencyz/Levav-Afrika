// PDR-0028 + PDR-0030: the job scout, admin only. Sources the admin controls,
// manual checks and reads, and the review queue the automatic morning scout
// fills. Nothing here publishes: a draft goes live only through
// jobs.adminCreateCurated, after an admin checks it.
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { jobDrafts, jobSources } from '../../db/schema.js';
import { adminProcedure, router } from '../trpc.js';
import { aiConfig } from '../lib/ai/kimi.js';
import { runMorningSlot } from '../lib/scout/morning.js';
import { SCOUT_LIMITS, ScoutError, discoverAdverts, precheck, readAdvert, usedToday, type ScoutFeature } from '../lib/scout/pipeline.js';

export { SCOUT_LIMITS };

/** Maps a pipeline refusal to the tRPC error the client turns into approved copy (scout.error.*). */
async function scoutCall<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof ScoutError)) throw error;
    const code = error.kind === 'limit' ? 'TOO_MANY_REQUESTS'
      : error.kind === 'unavailable' ? 'PRECONDITION_FAILED'
        : error.code === 'SCOUT_READ_FAILED' ? 'UNPROCESSABLE_CONTENT'
          : error.code === 'AI_PROVIDER_ERROR' ? 'SERVICE_UNAVAILABLE'
            : 'BAD_REQUEST';
    throw new TRPCError({ code, message: error.code });
  }
}

const sourceInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  kind: z.enum(['board', 'employer', 'government', 'ngo']),
  listingUrl: z.string().trim().max(1000),
  listingType: z.enum(['page', 'feed']).default('page'),
  jobsOnly: z.boolean().default(false),
  active: z.boolean().default(true),
});

export const scoutRouter = router({
  status: adminProcedure.query(async ({ ctx }) => {
    const available = aiConfig().enabled;
    const now = new Date();
    const left = async (feature: ScoutFeature) => (available ? Math.max(0, SCOUT_LIMITS[feature] - (await usedToday(ctx.user.userId, feature, now))) : 0);
    return { available, checksLeft: await left('job_check'), readsLeft: await left('job_read') };
  }),

  sources: adminProcedure.query(async () => db
    .select({
      id: jobSources.id,
      name: jobSources.name,
      kind: jobSources.kind,
      listingUrl: jobSources.listingUrl,
      listingType: jobSources.listingType,
      jobsOnly: jobSources.jobsOnly,
      active: jobSources.active,
      lastCheckedAt: jobSources.lastCheckedAt,
      lastFoundCount: jobSources.lastFoundCount,
      lastError: jobSources.lastError,
    })
    .from(jobSources)
    .orderBy(asc(jobSources.name), asc(jobSources.createdAt))),

  saveSource: adminProcedure.input(sourceInput).mutation(async ({ ctx, input }) => scoutCall(async () => {
    const listingUrl = precheck(input.listingUrl).toString();
    const values = { name: input.name, kind: input.kind, listingUrl, listingType: input.listingType, jobsOnly: input.listingType === 'feed' && input.jobsOnly, active: input.active };
    try {
      if (input.id) {
        const [row] = await db.update(jobSources).set({ ...values, updatedAt: new Date() }).where(eq(jobSources.id, input.id)).returning({ id: jobSources.id });
        if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
        return row;
      }
      const [row] = await db.insert(jobSources).values({ ...values, createdByUserId: ctx.user.userId }).returning({ id: jobSources.id });
      return row!;
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      if ((error as { code?: string }).code === '23505' || (error as { cause?: { code?: string } }).cause?.code === '23505') {
        throw new TRPCError({ code: 'CONFLICT', message: 'SCOUT_SOURCE_EXISTS' });
      }
      throw error;
    }
  })),

  /** Reads a source and returns advert links not yet listed or queued. */
  checkSource: adminProcedure.input(z.object({ sourceId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const [source] = await db.select().from(jobSources).where(eq(jobSources.id, input.sourceId));
    if (!source) throw new TRPCError({ code: 'NOT_FOUND' });
    if (!source.active) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'SCOUT_SOURCE_PAUSED' });
    let found: Awaited<ReturnType<typeof discoverAdverts>>;
    try {
      found = await discoverAdverts(source, ctx.user.userId);
    } catch (error) {
      if (error instanceof ScoutError && error.kind === 'input') {
        await db.update(jobSources).set({ lastCheckedAt: new Date(), lastFoundCount: null, lastError: error.code.slice(0, 60) }).where(eq(jobSources.id, source.id));
      }
      return scoutCall(() => Promise.reject(error));
    }
    const checkedAt = new Date();
    await db.update(jobSources).set({ lastCheckedAt: checkedAt, lastFoundCount: found.adverts.length, lastError: null }).where(eq(jobSources.id, source.id));
    return { sourceId: source.id, sourceName: source.name, listingUrl: found.listingUrl, adverts: found.adverts, alreadyListedCount: found.alreadyListedCount, checkedAt };
  }),

  /** Reads one advert page (or a pasted link) into drafts checked against the page. */
  readVacancy: adminProcedure
    .input(z.object({ url: z.string().trim().min(8).max(1000), sourceId: z.string().uuid().optional() }))
    .mutation(async ({ ctx, input }) => {
      let sourceName: string | null = null;
      if (input.sourceId) {
        const [source] = await db.select({ name: jobSources.name }).from(jobSources).where(eq(jobSources.id, input.sourceId));
        sourceName = source?.name ?? null;
      }
      return scoutCall(() => readAdvert(input.url, sourceName, ctx.user.userId));
    }),

  /** Drafts the morning scout prepared, waiting for an admin (and recent ones it could not read). */
  queue: adminProcedure.query(async () => {
    const rows = await db
      .select({
        id: jobDrafts.id,
        sourceName: jobDrafts.sourceName,
        advertUrl: jobDrafts.advertUrl,
        advertTitle: jobDrafts.advertTitle,
        status: jobDrafts.status,
        drafts: jobDrafts.drafts,
        pageUrl: jobDrafts.pageUrl,
        errorCode: jobDrafts.errorCode,
        createdAt: jobDrafts.createdAt,
      })
      .from(jobDrafts)
      .where(inArray(jobDrafts.status, ['pending', 'queued', 'failed']))
      .orderBy(desc(jobDrafts.createdAt))
      .limit(100);
    return rows.map((row) => ({
      ...row,
      drafts: Array.isArray(row.drafts) ? (row.drafts as Awaited<ReturnType<typeof readAdvert>>['drafts']) : [],
    }));
  }),

  /** An admin decides not to publish a queued advert. Kept, never deleted, so it is not found again. */
  skipDraft: adminProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const [row] = await db
      .update(jobDrafts)
      .set({ status: 'skipped', decidedByUserId: ctx.user.userId, decidedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(jobDrafts.id, input.id), inArray(jobDrafts.status, ['pending', 'failed', 'queued'])))
      .returning({ id: jobDrafts.id });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return row;
  }),

  /** Runs one morning-scout slot now, on the shared daily allowance, so an admin need not wait. */
  runNow: adminProcedure.mutation(async () => scoutCall(() => runMorningSlot())),
});
