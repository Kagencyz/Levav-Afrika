// PDR-0028: the job scout, admin only. It reads listing pages from sources the
// admin controls and turns advert pages into drafts. It never publishes: a
// draft goes live only through jobs.adminCreateCurated, after an admin checks it.
import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { aiUsage, jobSources, jobs } from '../../db/schema.js';
import { adminProcedure, router } from '../trpc.js';
import {
  AiInvalidOutputError,
  AiProviderError,
  AiUnavailableError,
  aiConfig,
  chatJson,
  estimateCostUsd,
  ratesFor,
  redactContact,
  type Usage,
} from '../lib/ai/kimi.js';
import { CvTextError, extractCvText } from '../lib/cvImport/extractText.js';
import { FetchRefusedError, checkUrl, fetchPage, type FetchedPage } from '../lib/scout/fetchPage.js';
import { extractLinks, htmlToText, linkTargets, pageTitle } from '../lib/scout/html.js';
import {
  PICK_INSTRUCTIONS,
  VACANCY_INSTRUCTIONS,
  aiVacanciesSchema,
  linksForPrompt,
  pickedAdvertsSchema,
  resolvePicks,
  toDrafts,
} from '../lib/scout/vacancy.js';

/** Per admin per rolling day (PDR-0028 §6). */
export const SCOUT_LIMITS = { job_check: 40, job_read: 80 } as const;
type ScoutFeature = keyof typeof SCOUT_LIMITS;
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_TEXT = 120;
const NO_USAGE: Usage = { promptTokens: 0, completionTokens: 0 };

async function usedToday(userId: string, feature: ScoutFeature, now: Date) {
  const [row] = await db
    .select({ total: count() })
    .from(aiUsage)
    .where(and(
      eq(aiUsage.userId, userId),
      eq(aiUsage.feature, feature),
      eq(aiUsage.outcome, 'started'),
      gte(aiUsage.createdAt, new Date(now.getTime() - DAY_MS)),
    ));
  return Number(row?.total ?? 0);
}

/** Same pattern as the CV reader: count and record under a per-admin lock, before any work. */
async function reserveUse(userId: string, feature: ScoutFeature, now: Date) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${feature}:${userId}`}))`);
    const [row] = await tx
      .select({ total: count() })
      .from(aiUsage)
      .where(and(
        eq(aiUsage.userId, userId),
        eq(aiUsage.feature, feature),
        eq(aiUsage.outcome, 'started'),
        gte(aiUsage.createdAt, new Date(now.getTime() - DAY_MS)),
      ));
    if (Number(row?.total ?? 0) >= SCOUT_LIMITS[feature]) return false;
    await tx.insert(aiUsage).values({ userId, feature, outcome: 'started', model: aiConfig().model });
    return true;
  });
}

async function logOutcome(userId: string, feature: ScoutFeature, outcome: 'ok' | 'invalid_output' | 'provider_error' | 'rejected_input', usage: Usage) {
  await db.insert(aiUsage).values({
    userId,
    feature,
    outcome,
    model: aiConfig().model,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    costMicroUsd: Math.round(estimateCostUsd(usage, ratesFor(aiConfig().model)) * 1_000_000),
  });
}

async function startUse(userId: string, feature: ScoutFeature) {
  if (!aiConfig().enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
  if (!(await reserveUse(userId, feature, new Date()))) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'SCOUT_LIMIT' });
}

async function fetchOrRefuse(userId: string, feature: ScoutFeature, url: string): Promise<FetchedPage> {
  try {
    return await fetchPage(url);
  } catch (error) {
    await logOutcome(userId, feature, 'rejected_input', NO_USAGE);
    if (error instanceof FetchRefusedError) throw new TRPCError({ code: 'BAD_REQUEST', message: `SCOUT_FETCH_${error.reason.toUpperCase()}` });
    throw error;
  }
}

/** Refuses a bad or private address before a daily use is spent on it. */
function precheck(raw: string) {
  try {
    return checkUrl(raw);
  } catch (error) {
    const reason = error instanceof FetchRefusedError ? error.reason : 'bad_url';
    throw new TRPCError({ code: 'BAD_REQUEST', message: `SCOUT_FETCH_${reason.toUpperCase()}` });
  }
}

async function aiFailure(userId: string, feature: ScoutFeature, error: unknown): Promise<never> {
  if (error instanceof AiInvalidOutputError) {
    await logOutcome(userId, feature, 'invalid_output', error.usage);
    throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'SCOUT_READ_FAILED' });
  }
  if (error instanceof AiProviderError) {
    await logOutcome(userId, feature, 'provider_error', error.usage);
    throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'AI_PROVIDER_ERROR' });
  }
  if (error instanceof AiUnavailableError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
  await logOutcome(userId, feature, 'provider_error', NO_USAGE);
  throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'AI_PROVIDER_ERROR' });
}

/** URLs from the list that are already a Levav listing's source. */
async function alreadyListed(urls: string[]) {
  if (urls.length === 0) return new Set<string>();
  const rows = await db.select({ url: jobs.sourceUrl }).from(jobs).where(inArray(jobs.sourceUrl, urls));
  return new Set(rows.map((row) => row.url).filter((url): url is string => Boolean(url)));
}

async function pageText(page: FetchedPage): Promise<{ text: string; title: string | null; raw: string; links?: Set<string> }> {
  if (page.kind === 'html') {
    const raw = page.body.toString('utf8');
    return { text: htmlToText(raw), title: pageTitle(raw), raw, links: linkTargets(raw, page.url) };
  }
  if (page.kind === 'text') {
    const raw = page.body.toString('utf8');
    return { text: raw.slice(0, 40_000), title: null, raw };
  }
  const text = await extractCvText(new Uint8Array(page.body), 'application/pdf');
  return { text, title: null, raw: text };
}

const sourceInput = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(2).max(160),
  kind: z.enum(['board', 'employer', 'government', 'ngo']),
  listingUrl: z.string().trim().max(1000),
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
      active: jobSources.active,
      lastCheckedAt: jobSources.lastCheckedAt,
      lastFoundCount: jobSources.lastFoundCount,
    })
    .from(jobSources)
    .orderBy(asc(jobSources.name), asc(jobSources.createdAt))),

  saveSource: adminProcedure.input(sourceInput).mutation(async ({ ctx, input }) => {
    const listingUrl = precheck(input.listingUrl).toString();
    try {
      if (input.id) {
        const [row] = await db
          .update(jobSources)
          .set({ name: input.name, kind: input.kind, listingUrl, active: input.active, updatedAt: new Date() })
          .where(eq(jobSources.id, input.id))
          .returning({ id: jobSources.id });
        if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
        return row;
      }
      const [row] = await db
        .insert(jobSources)
        .values({ name: input.name, kind: input.kind, listingUrl, active: input.active, createdByUserId: ctx.user.userId })
        .returning({ id: jobSources.id });
      return row!;
    } catch (error) {
      if (error instanceof TRPCError) throw error;
      if ((error as { code?: string; cause?: { code?: string } }).code === '23505' || (error as { cause?: { code?: string } }).cause?.code === '23505') {
        throw new TRPCError({ code: 'CONFLICT', message: 'SCOUT_SOURCE_EXISTS' });
      }
      throw error;
    }
  }),

  /** Reads a source's listing page and returns links that look like single adverts, not yet on Levav. */
  checkSource: adminProcedure.input(z.object({ sourceId: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const userId = ctx.user.userId;
    const [source] = await db.select().from(jobSources).where(eq(jobSources.id, input.sourceId));
    if (!source) throw new TRPCError({ code: 'NOT_FOUND' });
    if (!source.active) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'SCOUT_SOURCE_PAUSED' });
    const feature: ScoutFeature = 'job_check';
    await startUse(userId, feature);

    const page = await fetchOrRefuse(userId, feature, source.listingUrl);
    if (page.kind !== 'html') {
      await logOutcome(userId, feature, 'rejected_input', NO_USAGE);
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'SCOUT_FETCH_WRONG_TYPE' });
    }
    const listed = extractLinks(page.body.toString('utf8'), page.url);
    const known = await alreadyListed(listed.map((link) => link.url));
    const fresh = listed.filter((link) => !known.has(link.url));

    let adverts: { url: string; title: string }[] = [];
    let usage = NO_USAGE;
    if (fresh.length > 0) {
      try {
        const result = await chatJson(pickedAdvertsSchema, [
          { role: 'system', content: PICK_INSTRUCTIONS },
          // Redacted here as well as in the adapter: contact details never leave Levav (PDR-0026 §3).
          { role: 'user', content: redactContact(`Listing page: ${page.url}\n\nLinks:\n${linksForPrompt(fresh)}`) },
        ], { reasoningEffort: 'low', maxTokens: 4000, budgetMs: 40_000, timeoutMs: 35_000 });
        adverts = resolvePicks(result.data, fresh);
        usage = result.usage;
      } catch (error) {
        return aiFailure(userId, feature, error);
      }
    }
    await logOutcome(userId, feature, 'ok', usage);
    const checkedAt = new Date();
    await db.update(jobSources).set({ lastCheckedAt: checkedAt, lastFoundCount: adverts.length }).where(eq(jobSources.id, source.id));
    return { sourceId: source.id, sourceName: source.name, listingUrl: page.url, adverts, alreadyListedCount: known.size, checkedAt };
  }),

  /** Reads one advert page (or a pasted link) and returns drafts checked against the page. */
  readVacancy: adminProcedure
    .input(z.object({ url: z.string().trim().min(8).max(1000), sourceId: z.string().uuid().optional() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.userId;
      let sourceName: string | null = null;
      if (input.sourceId) {
        const [source] = await db.select({ name: jobSources.name }).from(jobSources).where(eq(jobSources.id, input.sourceId));
        sourceName = source?.name ?? null;
      }
      precheck(input.url);
      const feature: ScoutFeature = 'job_read';
      await startUse(userId, feature);

      const page = await fetchOrRefuse(userId, feature, input.url);
      let content: Awaited<ReturnType<typeof pageText>>;
      try {
        content = await pageText(page);
      } catch (error) {
        await logOutcome(userId, feature, 'rejected_input', NO_USAGE);
        if (error instanceof CvTextError) throw new TRPCError({ code: 'BAD_REQUEST', message: error.code === 'TOO_LARGE' ? 'SCOUT_FETCH_TOO_LARGE' : 'SCOUT_NO_TEXT' });
        throw error;
      }
      if (content.text.replace(/\s/g, '').length < MIN_TEXT) {
        await logOutcome(userId, feature, 'rejected_input', NO_USAGE);
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'SCOUT_NO_TEXT' });
      }

      const name = sourceName ?? new URL(page.url).hostname.replace(/^www\./, '');
      const known = await alreadyListed([...new Set([input.url, page.url])]);
      try {
        const { data, usage } = await chatJson(aiVacanciesSchema, [
          { role: 'system', content: VACANCY_INSTRUCTIONS },
          // Redacted here as well as in the adapter. The server, not the AI, picks the application email (PDR-0028 §3).
          { role: 'user', content: `Page address: ${page.url}\nPage title: ${content.title ?? '(none)'}\n\nPage text:\n"""\n${redactContact(content.text)}\n"""` },
        ], { reasoningEffort: 'low', maxTokens: 9000, budgetMs: 42_000, timeoutMs: 38_000 });
        await logOutcome(userId, feature, 'ok', usage);
        return {
          url: page.url,
          sourceName: name,
          alreadyListed: known.size > 0,
          drafts: toDrafts(data, { url: page.url, text: content.text, raw: content.raw, sourceName: name, links: content.links }),
        };
      } catch (error) {
        return aiFailure(userId, feature, error);
      }
    }),
});
