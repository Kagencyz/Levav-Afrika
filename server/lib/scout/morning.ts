// PDR-0030: the automatic morning scout. Several daily cron slots each run one
// self-balancing step inside Vercel's 60 s limit:
//   - if adverts are waiting in the queue, read up to READS_PER_SLOT of them
//     into drafts for an admin to review;
//   - otherwise, discover new adverts from the sources checked longest ago.
// Hobby crons fire anywhere within their hour, so slot order cannot be relied
// on; this design does not need it. Nothing is ever published from here.
import { and, asc, eq, lt, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { jobDrafts, jobSources } from '../../../db/schema.js';
import { ScoutError, discoverAdverts, readAdvert } from './pipeline.js';
import { robotsChecker } from './robots.js';

export const READS_PER_SLOT = 3;
export const MAX_ADVERTS_PER_SOURCE = 15;
export const MAX_ATTEMPTS = 3;
/** Start another source only this early in the slot: one discovery can take ~50 s. */
const DISCOVER_START_WINDOW_MS = 8_000;

export interface SlotResult {
  step: 'read' | 'discover' | 'idle';
  read: number;
  pending: number;
  failed: number;
  sourcesChecked: number;
  queuedNew: number;
  stoppedBy?: string;
}

async function discoverStep(result: SlotResult, robots: ReturnType<typeof robotsChecker>) {
  const started = Date.now();
  const sources = await db
    .select({ id: jobSources.id, name: jobSources.name, listingUrl: jobSources.listingUrl, listingType: jobSources.listingType, jobsOnly: jobSources.jobsOnly })
    .from(jobSources)
    .where(eq(jobSources.active, true))
    .orderBy(sql`${jobSources.lastCheckedAt} asc nulls first`, asc(jobSources.name));
  for (const source of sources) {
    if (result.sourcesChecked > 0 && Date.now() - started > DISCOVER_START_WINDOW_MS) break;
    // Skip sources already checked in the last 20 hours: once a day is enough.
    const [fresh] = await db
      .select({ id: jobSources.id })
      .from(jobSources)
      .where(and(eq(jobSources.id, source.id), sql`(${jobSources.lastCheckedAt} is null or ${jobSources.lastCheckedAt} < now() - interval '20 hours')`));
    if (!fresh) continue;
    result.sourcesChecked += 1;
    try {
      const found = await discoverAdverts(source, null, robots);
      const adverts = found.adverts.slice(0, MAX_ADVERTS_PER_SOURCE);
      if (adverts.length > 0) {
        const inserted = await db
          .insert(jobDrafts)
          .values(adverts.map((advert) => ({ sourceId: source.id, sourceName: source.name, advertUrl: advert.url, advertTitle: advert.title.slice(0, 300) })))
          .onConflictDoNothing({ target: jobDrafts.advertUrl })
          .returning({ id: jobDrafts.id });
        result.queuedNew += inserted.length;
      }
      await db.update(jobSources).set({ lastCheckedAt: new Date(), lastFoundCount: adverts.length, lastError: null }).where(eq(jobSources.id, source.id));
    } catch (error) {
      // A source that fails today is tried again tomorrow, not every slot, and the desk shows why.
      const code = error instanceof ScoutError ? error.code : 'SCOUT_FETCH_NETWORK';
      await db.update(jobSources).set({ lastCheckedAt: new Date(), lastFoundCount: null, lastError: code.slice(0, 60) }).where(eq(jobSources.id, source.id));
      if (error instanceof ScoutError && (error.kind === 'limit' || error.kind === 'unavailable')) {
        result.stoppedBy = error.code;
        return;
      }
      if (!(error instanceof ScoutError)) throw error;
    }
  }
}

async function readStep(result: SlotResult, robots: ReturnType<typeof robotsChecker>) {
  const waiting = await db
    .select({ id: jobDrafts.id })
    .from(jobDrafts)
    .where(and(eq(jobDrafts.status, 'queued'), lt(jobDrafts.attempts, MAX_ATTEMPTS)))
    .orderBy(asc(jobDrafts.createdAt))
    .limit(READS_PER_SLOT);
  await Promise.all(waiting.map(async ({ id }) => {
    // Claim the row: concurrent slots never read the same advert twice.
    const [row] = await db
      .update(jobDrafts)
      .set({ attempts: sql`${jobDrafts.attempts} + 1`, updatedAt: new Date() })
      .where(and(eq(jobDrafts.id, id), eq(jobDrafts.status, 'queued'), lt(jobDrafts.attempts, MAX_ATTEMPTS), lt(jobDrafts.updatedAt, new Date(Date.now() - 90_000))))
      .returning({ id: jobDrafts.id, advertUrl: jobDrafts.advertUrl, sourceName: jobDrafts.sourceName, attempts: jobDrafts.attempts });
    if (!row) return;
    result.read += 1;
    try {
      const reading = await readAdvert(row.advertUrl, row.sourceName, null, robots);
      const status = reading.alreadyListed ? 'skipped' : reading.drafts.length === 0 ? 'failed' : 'pending';
      await db
        .update(jobDrafts)
        .set({
          status,
          drafts: reading.drafts,
          pageUrl: reading.url,
          errorCode: reading.alreadyListed ? 'ALREADY_LISTED' : reading.drafts.length === 0 ? 'SCOUT_NO_VACANCY' : null,
          updatedAt: new Date(),
        })
        .where(eq(jobDrafts.id, row.id));
      if (status === 'pending') result.pending += 1;
      else result.failed += 1;
    } catch (error) {
      if (!(error instanceof ScoutError)) throw error;
      const retryable = error.kind === 'limit' || error.kind === 'unavailable';
      if (retryable) {
        // Not this advert's fault: give the attempt back and stop.
        await db.update(jobDrafts).set({ attempts: sql`greatest(${jobDrafts.attempts} - 1, 0)` }).where(eq(jobDrafts.id, row.id));
        result.stoppedBy = error.code;
        return;
      }
      const giveUp = row.attempts >= MAX_ATTEMPTS || error.kind === 'input';
      await db
        .update(jobDrafts)
        .set({ status: giveUp ? 'failed' : 'queued', errorCode: error.code, updatedAt: new Date() })
        .where(eq(jobDrafts.id, row.id));
      if (giveUp) result.failed += 1;
    }
  }));
}

/** One cron slot. Reads waiting adverts if there are any; otherwise discovers new ones. */
export async function runMorningSlot(): Promise<SlotResult> {
  const result: SlotResult = { step: 'idle', read: 0, pending: 0, failed: 0, sourcesChecked: 0, queuedNew: 0 };
  const robots = robotsChecker();
  const [{ waiting = 0 } = {}] = await db
    .select({ waiting: sql<number>`count(*)::int` })
    .from(jobDrafts)
    .where(and(eq(jobDrafts.status, 'queued'), lt(jobDrafts.attempts, MAX_ATTEMPTS)));
  if (waiting > 0) {
    result.step = 'read';
    await readStep(result, robots);
  } else {
    result.step = 'discover';
    await discoverStep(result, robots);
    if (result.sourcesChecked === 0) result.step = 'idle';
  }
  return result;
}
