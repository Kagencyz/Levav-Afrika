// PDR-0030: the automatic morning scout. Several daily cron slots each run one
// self-balancing step inside Vercel's 60 s limit:
//   - if adverts are waiting in the queue, read up to READS_PER_SLOT of them
//     into drafts for an admin to review;
//   - otherwise, discover new adverts from the one source checked longest ago.
// Hobby crons fire anywhere within their hour, so slots can overlap and their
// order cannot be relied on. Every unit of work is claimed with one atomic
// UPDATE before any allowance is spent, so overlapping slots never pay twice.
// Nothing is ever published from here.
import { and, asc, eq, gte, lt, or, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { jobDrafts, jobSources } from '../../../db/schema.js';
import { ScoutError, discoverAdverts, readAdvert, type ScoutTiming } from './pipeline.js';
import { robotsChecker } from './robots.js';

export const READS_PER_SLOT = 3;
export const MAX_ADVERTS_PER_SOURCE = 15;
export const MAX_ATTEMPTS = 3;
/** A claimed row nobody finished within this long belongs to a slot that was stopped. */
export const CLAIM_STALE_MS = 90_000;
/**
 * Worst case per step: robots 6 s + page 8 s (redirect robots usually cached; a new
 * origin adds up to 6 s) + AI 28 s + robots on adverts 6 s ≈ 48–54 s, inside Vercel's
 * 60 s. A slot that is stopped anyway costs little: its claim retries in about two hours.
 * The admin buttons keep the longer defaults.
 */
export const MORNING_TIMING: ScoutTiming = { fetchTimeoutMs: 8_000, aiBudgetMs: 28_000, aiTimeoutMs: 24_000 };

export interface SlotResult {
  step: 'read' | 'discover' | 'idle';
  read: number;
  pending: number;
  failed: number;
  sourcesChecked: number;
  queuedNew: number;
  /** Set when the slot stopped on Levav's own limit or the AI switch (a scout.error code). */
  stoppedBy?: string;
  /** True when there is no active source at all. */
  noSources?: boolean;
}

const notTheAdvertsFault = (error: ScoutError) => error.kind === 'limit' || error.kind === 'unavailable';

type ClaimedSource = { id: string; name: string; listing_url: string; listing_type: 'page' | 'feed'; jobs_only: boolean; previous: Date | string | null };

async function discoverStep(result: SlotResult, robots: ReturnType<typeof robotsChecker>) {
  // Claim the source checked longest ago, in one statement. A claimed source counts as
  // checked 18 hours ago: if this slot is stopped mid-way, it is tried again in about
  // two hours rather than by every slot. Finishing records the real time.
  const claimed = await db.execute<ClaimedSource>(sql`
    update job_sources s
       set last_checked_at = now() - interval '18 hours'
      from (
        select id, last_checked_at as previous
          from job_sources
         where active and (last_checked_at is null or last_checked_at < now() - interval '20 hours')
         order by last_checked_at asc nulls first, name asc
         limit 1
           for update skip locked
      ) pick
     where s.id = pick.id
 returning s.id, s.name, s.listing_url, s.listing_type, s.jobs_only, pick.previous`);
  const source = claimed.rows[0];
  if (!source) {
    const [{ active = 0 } = {}] = await db.select({ active: sql<number>`count(*)::int` }).from(jobSources).where(eq(jobSources.active, true));
    if (active === 0) result.noSources = true;
    return;
  }
  result.sourcesChecked = 1;
  try {
    const found = await discoverAdverts(
      { id: source.id, name: source.name, listingUrl: source.listing_url, listingType: source.listing_type, jobsOnly: source.jobs_only },
      null,
      robots,
      MORNING_TIMING,
    );
    const adverts = found.adverts.slice(0, MAX_ADVERTS_PER_SOURCE);
    if (adverts.length > 0) {
      const inserted = await db
        .insert(jobDrafts)
        .values(adverts.map((advert) => ({ sourceId: source.id, sourceName: source.name, advertUrl: advert.url, advertTitle: advert.title.slice(0, 300) })))
        .onConflictDoNothing({ target: jobDrafts.advertUrl })
        .returning({ id: jobDrafts.id });
      result.queuedNew += inserted.length;
    }
    await db.update(jobSources).set({ lastCheckedAt: new Date(), lastFoundCount: adverts.length, lastError: null, lastErrorAt: null }).where(eq(jobSources.id, source.id));
  } catch (error) {
    if (!(error instanceof ScoutError)) throw error;
    if (notTheAdvertsFault(error)) {
      // Levav's own limit or the AI switch: the source was not checked, so give its turn back.
      const previous = source.previous === null ? null : new Date(source.previous);
      await db.update(jobSources).set({ lastCheckedAt: previous }).where(eq(jobSources.id, source.id));
      result.stoppedBy = error.code;
      return;
    }
    // A site error keeps the claim (another try in about two hours); any other failure
    // counts as today's check. Either way the desk shows why.
    await db
      .update(jobSources)
      .set({ ...(error.kind === 'transient' ? {} : { lastCheckedAt: new Date() }), lastFoundCount: null, lastError: error.code.slice(0, 60), lastErrorAt: new Date() })
      .where(eq(jobSources.id, source.id));
  }
}

/** Rows claimed MAX_ATTEMPTS times by slots that never finished: stop waiting for them. */
async function retireStuckRows() {
  await db
    .update(jobDrafts)
    .set({ status: 'failed', errorCode: 'SCOUT_READ_FAILED', updatedAt: new Date() })
    .where(and(eq(jobDrafts.status, 'queued'), gte(jobDrafts.attempts, MAX_ATTEMPTS), lt(jobDrafts.updatedAt, new Date(Date.now() - CLAIM_STALE_MS))));
}

/** Free to claim: no slot has tried it yet, or the last try is old enough to have been stopped. */
const claimable = () => and(
  eq(jobDrafts.status, 'queued'),
  lt(jobDrafts.attempts, MAX_ATTEMPTS),
  or(eq(jobDrafts.attempts, 0), lt(jobDrafts.updatedAt, new Date(Date.now() - CLAIM_STALE_MS))),
);

async function readStep(result: SlotResult, robots: ReturnType<typeof robotsChecker>) {
  const waiting = await db
    .select({ id: jobDrafts.id })
    .from(jobDrafts)
    .where(claimable())
    .orderBy(asc(jobDrafts.createdAt))
    .limit(READS_PER_SLOT);
  await Promise.all(waiting.map(async ({ id }) => {
    // Claim the row: concurrent slots never read the same advert twice.
    const [row] = await db
      .update(jobDrafts)
      .set({ attempts: sql`${jobDrafts.attempts} + 1`, updatedAt: new Date() })
      .where(and(eq(jobDrafts.id, id), claimable()))
      .returning({ id: jobDrafts.id, advertUrl: jobDrafts.advertUrl, sourceName: jobDrafts.sourceName, attempts: jobDrafts.attempts });
    if (!row) return;
    result.read += 1;
    // Every write below touches the row only while it is still queued: an admin's Skip wins.
    const stillQueued = and(eq(jobDrafts.id, row.id), eq(jobDrafts.status, 'queued'));
    try {
      const reading = await readAdvert(row.advertUrl, row.sourceName, null, robots, MORNING_TIMING);
      const status = reading.alreadyListed ? 'skipped' : reading.drafts.length === 0 ? 'failed' : 'pending';
      const [saved] = await db
        .update(jobDrafts)
        .set({
          status,
          drafts: reading.drafts,
          pageUrl: reading.url,
          errorCode: reading.alreadyListed ? 'ALREADY_LISTED' : reading.drafts.length === 0 ? 'SCOUT_NO_VACANCY' : null,
          updatedAt: new Date(),
        })
        .where(stillQueued)
        .returning({ id: jobDrafts.id });
      if (!saved) return;
      if (status === 'pending') result.pending += 1;
      else result.failed += 1;
    } catch (error) {
      if (!(error instanceof ScoutError)) throw error;
      if (notTheAdvertsFault(error)) {
        // Not this advert's fault: give the attempt back and stop.
        await db.update(jobDrafts).set({ attempts: sql`greatest(${jobDrafts.attempts} - 1, 0)` }).where(stillQueued);
        result.stoppedBy = error.code;
        return;
      }
      // A site error or AI failure is tried again in a later slot, up to MAX_ATTEMPTS.
      // An address that cannot work (missing, disallowed, wrong type) fails at once.
      const giveUp = error.kind === 'input' || row.attempts >= MAX_ATTEMPTS;
      const [saved] = await db
        .update(jobDrafts)
        .set({ status: giveUp ? 'failed' : 'queued', errorCode: error.code, updatedAt: new Date() })
        .where(stillQueued)
        .returning({ id: jobDrafts.id });
      if (saved && giveUp) result.failed += 1;
    }
  }));
}

/** One cron slot. Reads waiting adverts if there are any; otherwise discovers new ones. */
export async function runMorningSlot(): Promise<SlotResult> {
  const result: SlotResult = { step: 'idle', read: 0, pending: 0, failed: 0, sourcesChecked: 0, queuedNew: 0 };
  const robots = robotsChecker();
  await retireStuckRows();
  const [{ waiting = 0 } = {}] = await db
    .select({ waiting: sql<number>`count(*)::int` })
    .from(jobDrafts)
    .where(claimable());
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
