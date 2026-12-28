// PDR-0028 + PDR-0030: the job scout, admin only. Sources the admin controls,
// manual checks and reads, and the review queue the automatic morning scout
// fills. Nothing here publishes: a draft goes live only through
// jobs.adminCreateCurated, after an admin checks it.
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { jobDrafts, jobSources, jobs } from '../../db/schema.js';
import { adminProcedure, router } from '../trpc.js';
import { aiConfig } from '../lib/ai/kimi.js';
import { detailsLeft, retryFailed, startDetails } from '../lib/scout/details.js';
import { runMorningSlot } from '../lib/scout/morning.js';
import { readyToPublish } from '../lib/scout/vacancy.js';
import { SCOUT_LIMITS, ScoutError, discoverAdverts, precheck, readAdvert, usedToday, type ScoutFeature } from '../lib/scout/pipeline.js';

export { SCOUT_LIMITS };

const QUEUE_LIST_LIMIT = 200;
const FAILED_LIST_LIMIT = 30;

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
      lastErrorAt: jobSources.lastErrorAt,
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
      if (error instanceof ScoutError && (error.kind === 'input' || error.kind === 'transient')) {
        await db.update(jobSources).set({ lastCheckedAt: new Date(), lastFoundCount: null, lastError: error.code.slice(0, 60), lastErrorAt: new Date() }).where(eq(jobSources.id, source.id));
      }
      return scoutCall(() => Promise.reject(error));
    }
    const checkedAt = new Date();
    await db.update(jobSources).set({ lastCheckedAt: checkedAt, lastFoundCount: found.adverts.length, lastError: null, lastErrorAt: null }).where(eq(jobSources.id, source.id));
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

  /**
   * The review queue: every draft waiting for an admin (oldest first), the adverts
   * still to be read, and the most recent ones Levav could not read. Counts are exact
   * even where a list is shortened. Which posts are already live comes from the listings.
   */
  queue: adminProcedure.query(async () => {
    const columns = {
      id: jobDrafts.id,
      sourceName: jobDrafts.sourceName,
      advertUrl: jobDrafts.advertUrl,
      advertTitle: jobDrafts.advertTitle,
      status: jobDrafts.status,
      drafts: jobDrafts.drafts,
      publishedJobIds: jobDrafts.publishedJobIds,
      pageUrl: jobDrafts.pageUrl,
      errorCode: jobDrafts.errorCode,
      createdAt: jobDrafts.createdAt,
    };
    const [pending, queued, failed, totals] = await Promise.all([
      db.select(columns).from(jobDrafts).where(eq(jobDrafts.status, 'pending')).orderBy(asc(jobDrafts.createdAt)).limit(QUEUE_LIST_LIMIT),
      db.select(columns).from(jobDrafts).where(eq(jobDrafts.status, 'queued')).orderBy(asc(jobDrafts.createdAt)).limit(QUEUE_LIST_LIMIT),
      db.select(columns).from(jobDrafts).where(eq(jobDrafts.status, 'failed')).orderBy(desc(jobDrafts.createdAt)).limit(FAILED_LIST_LIMIT),
      db.select({ status: jobDrafts.status, total: count() }).from(jobDrafts).where(inArray(jobDrafts.status, ['pending', 'queued', 'failed'])).groupBy(jobDrafts.status),
    ]);
    const urls = [...new Set(pending.flatMap((row) => [row.advertUrl, row.pageUrl].filter((url): url is string => Boolean(url))))];
    const live = urls.length === 0 ? [] : await db
      .select({ url: jobs.sourceUrl, title: jobs.title })
      .from(jobs)
      .where(and(inArray(jobs.sourceUrl, urls), eq(jobs.status, 'open')));
    const liveKeys = new Set(live.map((row) => `${row.url}\n${row.title.toLowerCase()}`));
    const isLive = (row: { advertUrl: string; pageUrl: string | null }, title: string) =>
      liveKeys.has(`${row.pageUrl ?? row.advertUrl}\n${title.toLowerCase()}`) || liveKeys.has(`${row.advertUrl}\n${title.toLowerCase()}`);
    type Draft = Awaited<ReturnType<typeof readAdvert>>['drafts'][number];
    const shape = (row: (typeof pending)[number]) => {
      const drafts = Array.isArray(row.drafts) ? (row.drafts as Draft[]) : [];
      const recorded = (row.publishedJobIds ?? {}) as Record<string, string>;
      const { publishedJobIds: _ids, ...rest } = row;
      return { ...rest, drafts: drafts.map((draft, index) => ({ ...draft, published: Boolean(recorded[String(index)]) || isLive(row, draft.title), ready: row.status === 'pending' && readyToPublish(draft, row.createdAt) })) };
    };
    const counts = { pending: 0, queued: 0, failed: 0 };
    for (const row of totals) counts[row.status as keyof typeof counts] = Number(row.total);
    return { items: [...pending, ...queued, ...failed].map(shape), counts };
  }),

  /**
   * An admin finishes with a queued advert. Kept, never deleted, so it is not found again.
   * If any of its posts went live it is recorded as published, so the record matches what happened.
   */
  skipDraft: adminProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const [row] = await db
      .update(jobDrafts)
      .set({
        status: sql`case when ${jobDrafts.publishedJobIds} <> '{}'::jsonb or exists (
          select 1 from jsonb_array_elements(coalesce(${jobDrafts.drafts}, '[]'::jsonb)) as post
            join jobs live on live.source_url in (${jobDrafts.advertUrl}, coalesce(${jobDrafts.pageUrl}, ${jobDrafts.advertUrl}))
                          and live.status = 'open'
                          and lower(live.title) = lower(post->>'title')
        ) then 'published'::job_draft_status else 'skipped'::job_draft_status end`,
        decidedByUserId: ctx.user.userId,
        decidedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(jobDrafts.id, input.id), inArray(jobDrafts.status, ['pending', 'failed', 'queued'])))
      .returning({ id: jobDrafts.id, status: jobDrafts.status });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return row;
  }),

  /** Runs one morning-scout slot now, on the shared daily allowance, so an admin need not wait. */
  runNow: adminProcedure.mutation(async () => scoutCall(() => runMorningSlot())),

  /** PDR-0065: open jobs that still show only a summary, and whether Levav is writing some out now. */
  detailsLeft: adminProcedure.query(({ ctx }) => detailsLeft(ctx.user.userId)),

  /** Starts writing them out and answers at once: a phone would give up on a request this long. */
  fillDetails: adminProcedure.input(z.object({ again: z.boolean() }).strict()).mutation(async ({ ctx, input }) => {
    if (!aiConfig().enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    if (input.again) await retryFailed();
    startDetails(ctx.user.userId);
    return { started: true };
  }),
});
