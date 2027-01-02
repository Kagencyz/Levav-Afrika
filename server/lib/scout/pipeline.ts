// PDR-0028 + PDR-0030: the scout's two steps, shared by the admin buttons and
// the automatic morning run so both follow the same safety rules.
//   discoverAdverts: read a source (an HTML listing page or an RSS/Atom feed)
//                    and return the advert links not yet on Levav.
//   readAdvert:      read one advert page into drafts checked against the page.
// Every step that can cost money first reserves a daily use under an advisory
// lock and records its outcome in ai_usage. Nothing here publishes a job.
import { and, count, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { aiUsage, jobDrafts, jobSources, jobs } from '../../../db/schema.js';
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
} from '../ai/kimi.js';
import { CvTextError, extractCvText } from '../cvImport/extractText.js';
import { boardFor, boardJob, boardJobs, type Board, type BoardJob } from './boards.js';
import { parseFeed } from './feed.js';
import { FetchRefusedError, checkUrl, fetchPage, type FetchedPage } from './fetchPage.js';
import { extractLinks, htmlToText, linkTargets, pageTitle } from './html.js';
import { robotsChecker, type RobotsVerdict } from './robots.js';
import {
  PICK_INSTRUCTIONS,
  VACANCY_INSTRUCTIONS,
  aiVacanciesSchema,
  linksForPrompt,
  pickedAdvertsSchema,
  resolvePicks,
  toDrafts,
  type VacancyDraft,
} from './vacancy.js';
import { pageShutsPeopleOut, shutsPeopleOut } from '../openToAll.js';
import { againstOurValues } from './values.js';

/** Daily limits. Per admin for the buttons; one shared pool for the automatic run (actor null). */
export const SCOUT_LIMITS = { job_check: 40, job_read: 200 } as const;
export type ScoutFeature = keyof typeof SCOUT_LIMITS;
/** Who is spending: an admin's user id, or null for the automatic morning run. */
export type Actor = string | null;

const DAY_MS = 24 * 60 * 60 * 1000;
export const MIN_TEXT = 120;
export const NO_USAGE: Usage = { promptTokens: 0, completionTokens: 0 };

/**
 * A refusal with a stable code; routes map it to approved copy (scout.error.*).
 * kind: 'input' = this address will not work (bad, blocked, missing, disallowed);
 * 'transient' = the site erred or timed out, so try again in a later run;
 * 'limit' / 'unavailable' = Levav's own allowance or AI switch, not the advert's fault;
 * 'ai' = the AI call failed.
 */
export class ScoutError extends Error {
  constructor(public readonly code: string, public readonly kind: 'input' | 'transient' | 'limit' | 'ai' | 'unavailable' = 'input') {
    super(code);
    this.name = 'ScoutError';
  }
}

const actorIs = (actor: Actor) => (actor === null ? isNull(aiUsage.userId) : eq(aiUsage.userId, actor));

export async function usedToday(actor: Actor, feature: ScoutFeature, now = new Date()) {
  const [row] = await db
    .select({ total: count() })
    .from(aiUsage)
    .where(and(actorIs(actor), eq(aiUsage.feature, feature), eq(aiUsage.outcome, 'started'), gte(aiUsage.createdAt, new Date(now.getTime() - DAY_MS))));
  return Number(row?.total ?? 0);
}

/** Counts and records under a per-actor lock, before any work (same pattern as the CV reader). */
async function reserveUse(actor: Actor, feature: ScoutFeature) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`${feature}:${actor ?? 'system'}`}))`);
    const [row] = await tx
      .select({ total: count() })
      .from(aiUsage)
      .where(and(actorIs(actor), eq(aiUsage.feature, feature), eq(aiUsage.outcome, 'started'), gte(aiUsage.createdAt, new Date(Date.now() - DAY_MS))));
    if (Number(row?.total ?? 0) >= SCOUT_LIMITS[feature]) return false;
    await tx.insert(aiUsage).values({ userId: actor, feature, outcome: 'started', model: aiConfig().model });
    return true;
  });
}

export async function logOutcome(actor: Actor, feature: ScoutFeature, outcome: 'ok' | 'invalid_output' | 'provider_error' | 'rejected_input', usage: Usage) {
  await db.insert(aiUsage).values({
    userId: actor,
    feature,
    outcome,
    model: aiConfig().model,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    costMicroUsd: Math.round(estimateCostUsd(usage, ratesFor(aiConfig().model)) * 1_000_000),
  });
}

export async function startUse(actor: Actor, feature: ScoutFeature) {
  if (!aiConfig().enabled) throw new ScoutError('AI_UNAVAILABLE', 'unavailable');
  if (!(await reserveUse(actor, feature))) throw new ScoutError('SCOUT_LIMIT', 'limit');
}

/** Refuses a bad or private address before a daily use is spent on it. */
export function precheck(raw: string) {
  try {
    return checkUrl(raw);
  } catch (error) {
    const reason = error instanceof FetchRefusedError ? error.reason : 'bad_url';
    throw new ScoutError(`SCOUT_FETCH_${reason.toUpperCase()}`);
  }
}

/** Time limits. The automatic run uses tighter ones so a whole step fits in Vercel's 60 s. */
export interface ScoutTiming { fetchTimeoutMs?: number; aiBudgetMs?: number; aiTimeoutMs?: number }

function robotsRefusal(verdict: RobotsVerdict): ScoutError | null {
  if (verdict === 'allowed') return null;
  return verdict === 'disallowed'
    ? new ScoutError('SCOUT_ROBOTS_DISALLOWED')
    : new ScoutError('SCOUT_FETCH_NETWORK', 'transient');
}

/** A site error, timeout or rate limit is "not this run"; anything else is about the address itself. */
function fetchRefusal(error: FetchRefusedError): ScoutError {
  const code = `SCOUT_FETCH_${error.reason.toUpperCase()}`;
  const transient = error.reason === 'timeout' || error.reason === 'network'
    || (error.reason === 'http_error' && (error.status === undefined || error.status >= 500 || error.status === 429 || error.status === 408));
  return new ScoutError(code, transient ? 'transient' : 'input');
}

export async function fetchOrRefuse(actor: Actor, feature: ScoutFeature, url: string, robots: (url: string) => Promise<RobotsVerdict>, timing: ScoutTiming = {}, json = false): Promise<FetchedPage> {
  const refused = robotsRefusal(await robots(url));
  if (refused) {
    await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
    throw refused;
  }
  try {
    // Every redirect target is checked against its own site's robots.txt as well.
    return await fetchPage(url, {
      timeoutMs: timing.fetchTimeoutMs,
      json,
      beforeRedirect: async (target) => {
        const hop = robotsRefusal(await robots(target));
        if (hop) throw hop;
      },
    });
  } catch (error) {
    await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
    if (error instanceof FetchRefusedError) throw fetchRefusal(error);
    throw error;
  }
}

export async function aiFailure(actor: Actor, feature: ScoutFeature, error: unknown): Promise<never> {
  if (error instanceof AiInvalidOutputError) {
    await logOutcome(actor, feature, 'invalid_output', error.usage);
    throw new ScoutError('SCOUT_READ_FAILED', 'ai');
  }
  if (error instanceof AiProviderError) {
    await logOutcome(actor, feature, 'provider_error', error.usage);
    throw new ScoutError('AI_PROVIDER_ERROR', 'ai');
  }
  if (error instanceof AiUnavailableError) throw new ScoutError('AI_UNAVAILABLE', 'unavailable');
  await logOutcome(actor, feature, 'provider_error', NO_USAGE);
  throw new ScoutError('AI_PROVIDER_ERROR', 'ai');
}

/** Advert URLs that are already a Levav listing, or already in the review queue. */
export async function alreadyKnown(urls: string[]) {
  if (urls.length === 0) return { listed: new Set<string>(), queued: new Set<string>() };
  const listedRows = await db.select({ url: jobs.sourceUrl }).from(jobs).where(inArray(jobs.sourceUrl, urls));
  const queuedRows = await db.select({ url: jobDrafts.advertUrl }).from(jobDrafts).where(inArray(jobDrafts.advertUrl, urls));
  return {
    listed: new Set(listedRows.map((row) => row.url).filter((url): url is string => Boolean(url))),
    queued: new Set(queuedRows.map((row) => row.url)),
  };
}

export interface SourceForScout { id: string; name: string; listingUrl: string; listingType: 'page' | 'feed'; jobsOnly: boolean }

export interface Discovery { listingUrl: string; adverts: { url: string; title: string }[]; alreadyListedCount: number }

/**
 * Reads a source and returns advert links that are neither listed nor queued.
 * A jobs-only feed needs no AI; a mixed feed or an HTML page asks the AI to pick
 * which links are single adverts, from the links on the page only.
 */
export async function discoverAdverts(
  source: SourceForScout,
  actor: Actor,
  robots: (url: string) => Promise<RobotsVerdict> = robotsChecker(),
  timing: ScoutTiming = {},
): Promise<Discovery> {
  const feature: ScoutFeature = 'job_check';
  await startUse(actor, feature);
  // An employer's own hiring system lists its jobs as data: no AI is needed to pick them (PDR-0040).
  const board = boardFor(source.listingUrl);
  const page = await fetchOrRefuse(actor, feature, board ? board.dataUrl : source.listingUrl, robots, timing, board !== null);

  let candidates: { url: string; text: string }[];
  if (board) {
    const jobsOnBoard = boardJobs(board, page.body.toString('utf8'));
    if (!jobsOnBoard) {
      await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
      throw new ScoutError('SCOUT_FETCH_WRONG_TYPE');
    }
    candidates = jobsOnBoard.map((job) => ({ url: job.url, text: job.title }));
  } else if (page.kind === 'feed' || source.listingType === 'feed') {
    const items = page.kind === 'feed' || page.kind === 'text' ? parseFeed(page.body.toString('utf8'), page.url) : null;
    if (!items) {
      await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
      throw new ScoutError('SCOUT_NOT_A_FEED');
    }
    candidates = items.map((item) => ({ url: item.url, text: item.title }));
  } else if (page.kind === 'html') {
    candidates = extractLinks(page.body.toString('utf8'), page.url);
  } else {
    await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
    throw new ScoutError('SCOUT_FETCH_WRONG_TYPE');
  }

  const known = await alreadyKnown(candidates.map((link) => link.url));
  const fresh = candidates.filter((link) => !known.listed.has(link.url) && !known.queued.has(link.url));

  let adverts: { url: string; title: string }[] = [];
  let usage = NO_USAGE;
  if (fresh.length > 0 && (board || source.jobsOnly)) {
    adverts = fresh.map((link) => ({ url: link.url, title: link.text }));
  } else if (fresh.length > 0) {
    try {
      const result = await chatJson(pickedAdvertsSchema, [
        { role: 'system', content: PICK_INSTRUCTIONS },
        // Redacted here as well as in the adapter: contact details never leave Levav (PDR-0026 §3).
        { role: 'user', content: redactContact(`Listing page: ${page.url}\n\nLinks:\n${linksForPrompt(fresh)}`) },
      ], { reasoningEffort: 'low', maxTokens: 4000, budgetMs: timing.aiBudgetMs ?? 40_000, timeoutMs: timing.aiTimeoutMs ?? 35_000 });
      adverts = resolvePicks(result.data, fresh);
      usage = result.usage;
    } catch (error) {
      return aiFailure(actor, feature, error);
    }
  }
  // Work in alcohol or gambling is never brought in (PDR-0058).
  adverts = adverts.filter((advert) => !againstOurValues(advert));
  // Drop adverts the site asks automated readers not to visit, so they are never queued.
  const verdicts = await Promise.all(adverts.map((advert) => robots(boardFor(advert.url)?.dataUrl ?? advert.url)));
  adverts = adverts.filter((_, index) => verdicts[index] === 'allowed');
  await logOutcome(actor, feature, 'ok', usage);
  return { listingUrl: board ? source.listingUrl : page.url, adverts, alreadyListedCount: known.listed.size };
}

/** The name of the source that is this company's own board, if there is one. */
async function boardOwner(board: Board): Promise<string | null> {
  const sources = await db.select({ name: jobSources.name, listingUrl: jobSources.listingUrl }).from(jobSources);
  return sources.find((source) => {
    const own = boardFor(source.listingUrl);
    return own !== null && own.system === board.system && own.company.toLowerCase() === board.company.toLowerCase();
  })?.name ?? null;
}

export async function pageText(page: FetchedPage): Promise<{ text: string; title: string | null; raw: string; links?: Set<string> }> {
  if (page.kind === 'html') {
    const raw = page.body.toString('utf8');
    return { text: htmlToText(raw), title: pageTitle(raw), raw, links: linkTargets(raw, page.url) };
  }
  if (page.kind === 'text' || page.kind === 'feed') {
    const raw = page.body.toString('utf8');
    return { text: raw.slice(0, 40_000), title: null, raw };
  }
  const text = await extractCvText(new Uint8Array(page.body), 'application/pdf');
  return { text, title: null, raw: text };
}

export interface Reading { url: string; sourceName: string; alreadyListed: boolean; drafts: VacancyDraft[] }

/** Reads one advert page into drafts checked against the page (PDR-0028 §3). Never publishes. */
export async function readAdvert(
  url: string,
  sourceName: string | null,
  actor: Actor,
  robots: (url: string) => Promise<RobotsVerdict> = robotsChecker(),
  timing: ScoutTiming = {},
): Promise<Reading> {
  precheck(url);
  const feature: ScoutFeature = 'job_read';
  await startUse(actor, feature);
  const board = boardFor(url);
  const advertBoard = board?.jobId ? board : null;
  let page = await fetchOrRefuse(actor, feature, advertBoard ? advertBoard.dataUrl : url, robots, timing, advertBoard !== null);
  let posted: BoardJob | null = null;
  if (advertBoard) {
    posted = boardJob(advertBoard, page.body.toString('utf8'));
    if (!posted) {
      await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
      throw new ScoutError('SCOUT_FETCH_HTTP_ERROR');
    }
    page = { url: posted.url, kind: 'text', body: Buffer.from(posted.text) };
  }

  // Lever does not name the employer. The name an admin gave to that employer's own board is trusted; any other source's name is not.
  const employer = posted && advertBoard ? posted.employer ?? (await boardOwner(advertBoard)) : null;

  let content: Awaited<ReturnType<typeof pageText>>;
  try {
    content = await pageText(page);
  } catch (error) {
    await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
    if (error instanceof CvTextError) throw new ScoutError(error.code === 'TOO_LARGE' ? 'SCOUT_FETCH_TOO_LARGE' : 'SCOUT_NO_TEXT');
    throw error;
  }
  if (content.text.replace(/\s/g, '').length < MIN_TEXT) {
    await logOutcome(actor, feature, 'rejected_input', NO_USAGE);
    throw new ScoutError('SCOUT_NO_TEXT');
  }

  const name = sourceName ?? employer ?? new URL(page.url).hostname.replace(/^www\./, '');
  const known = await alreadyKnown([...new Set([url, page.url])]);
  let reply: Awaited<ReturnType<typeof chatJson<typeof aiVacanciesSchema>>>;
  try {
    reply = await chatJson(aiVacanciesSchema, [
      { role: 'system', content: VACANCY_INSTRUCTIONS },
      // Redacted here as well as in the adapter. The server, not the AI, picks the application email (PDR-0028 §3).
      { role: 'user', content: `Page address: ${page.url}\nPage title: ${posted?.title ?? content.title ?? '(none)'}\n\nPage text:\n"""\n${redactContact(content.text)}\n"""` },
    ], { reasoningEffort: 'low', maxTokens: 9000, budgetMs: timing.aiBudgetMs ?? 42_000, timeoutMs: timing.aiTimeoutMs ?? 38_000 });
  } catch (error) {
    return aiFailure(actor, feature, error);
  }
  await logOutcome(actor, feature, 'ok', reply.usage);
  // Outside the AI try block: a fault in Levav's own checks must never be reported as an AI failure.
  const drafts = toDrafts(reply.data, { url: page.url, text: content.text, raw: content.raw, sourceName: name, links: content.links, board: posted ? { title: posted.title, employer, deadline: posted.deadline, zambian: posted.zambian } : undefined });
  // PDR-0074: a job that may choose people by who they are is never published from here; an admin sees the words and decides.
  // With one job on the page, the page's own words speak for it, even where the summary left them out.
  const kept = drafts.filter((draft) => !againstOurValues(draft)).map((draft): VacancyDraft => {
    const doubt = shutsPeopleOut(draft) ?? (drafts.length === 1 ? pageShutsPeopleOut({ ...draft, text: content.text }) : null);
    return doubt === null ? draft : { ...draft, doubt, warnings: [...draft.warnings, 'open_to_all'] };
  });
  if (drafts.length > 0 && kept.length === 0) throw new ScoutError('SCOUT_LEFT_OUT');
  return {
    url: page.url,
    sourceName: name,
    alreadyListed: known.listed.size > 0,
    drafts: kept,
  };
}
