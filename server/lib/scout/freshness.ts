// PDR-0029: keeps "every listing is still open" true without ever closing a
// live job by mistake. A scheduled run re-reads the original advert behind
// each open curated listing. No AI, and no reading of the advert's wording:
// only firm signals close a listing.
//
// Closes when:
//   - its closing date has passed (closes_at is the end of the closing day, as JobForm writes it);
//   - the advert page answers 404 or 410 on two checks in a row, at least
//     MIN_HOURS_BETWEEN_STRIKES apart (one missing page can be a site hiccup,
//     and a cron delivered twice must not count twice).
// Never closes because a site was slow, unreachable or refused us: that is
// "not reached", shown as such to the admin, and it breaks a strike run.
import { and, asc, eq, gt, isNotNull, lte, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { jobAuditLog, jobs } from '../../../db/schema.js';
import { boardFor, boardJob, boardJobs } from './boards.js';
import { FetchRefusedError, fetchPage } from './fetchPage.js';

export const FRESHNESS_BATCH = 25;
export const MIN_HOURS_BETWEEN_STRIKES = 20;
const HOUR_MS = 60 * 60 * 1000;
const PER_PAGE_TIMEOUT_MS = 10_000;
const CONCURRENCY = 4;
const LAPSED_PER_RUN = 200;

/** Stored in jobs.review_note; the admin desk shows each through approved copy (jobs.admin.autoClosed.*). */
export const AUTO_CLOSED = {
  closingDate: 'AUTO_CLOSED_CLOSING_DATE',
  advertMissing: 'AUTO_CLOSED_ADVERT_MISSING',
} as const;

export type CheckOutcome =
  | { kind: 'reachable' }
  | { kind: 'missing'; status: number }
  | { kind: 'unreachable'; reason: string };

/** Whether the advert page is there. Its wording is not read. */
export async function checkAdvert(url: string, fetcher: typeof fetchPage = fetchPage): Promise<CheckOutcome> {
  const board = boardFor(url);
  try {
    // A hiring system sends visitors of a closed advert to its job list, so the page always "answers".
    // Its data says whether the job itself is still there (PDR-0040).
    if (board?.jobId) {
      const reply = await fetcher(board.dataUrl, { timeoutMs: PER_PAGE_TIMEOUT_MS, json: true });
      if (board.system !== 'workable') return { kind: 'reachable' };
      // One shared address for the whole board: gone only when the list itself reads properly.
      const body = reply.body.toString('utf8');
      if (boardJob(board, body, null)) return { kind: 'reachable' };
      return boardJobs({ ...board, jobId: null }, body, '') ? { kind: 'missing', status: 404 } : { kind: 'unreachable', reason: 'wrong_type' };
    }
    await fetcher(url, { timeoutMs: PER_PAGE_TIMEOUT_MS });
    return { kind: 'reachable' };
  } catch (error) {
    if (error instanceof FetchRefusedError && error.reason === 'http_error' && (error.status === 404 || error.status === 410)) {
      return { kind: 'missing', status: error.status };
    }
    return { kind: 'unreachable', reason: error instanceof FetchRefusedError ? error.reason : 'network' };
  }
}

export interface FreshnessResult {
  checked: number;
  stillOpen: number;
  closed: number;
  missingOnce: number;
  unreachable: number;
  closedByDate: number;
}

/**
 * Closes one listing if it is still open and `extra` still holds, and audits
 * it, in one transaction. The guards live in the UPDATE, so concurrent runs or
 * a duplicate cron delivery cannot close twice or close early.
 */
async function close(jobId: string, reason: string, extra: SQL | undefined, detail: Record<string, unknown>) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const [row] = await tx
      .update(jobs)
      .set({ status: 'closed', reviewNote: reason, sourceAttemptedAt: now, updatedAt: now })
      .where(and(eq(jobs.id, jobId), eq(jobs.status, 'open'), extra))
      .returning({ id: jobs.id });
    if (!row) return false;
    // A system action: no human actor (allowed for 'job.auto_close' only, by a check constraint).
    await tx.insert(jobAuditLog).values({ actorUserId: null, action: 'job.auto_close', entityType: 'job', entityId: jobId, detail });
    return true;
  });
}

/** One scheduled run: the listings attempted longest ago first, within a time budget. */
export async function checkListings(
  options: { limit?: number; budgetMs?: number; fetcher?: typeof fetchPage; now?: Date } = {},
): Promise<FreshnessResult> {
  const now = options.now ?? new Date();
  const started = Date.now();
  const budget = options.budgetMs ?? 45_000;
  const result: FreshnessResult = { checked: 0, stillOpen: 0, closed: 0, missingOnce: 0, unreachable: 0, closedByDate: 0 };
  // closes_at already marks the end of the closing day (JobForm sends 23:59:59 local time).
  const dayEnded = now;

  // Closing day over: no page needed. Bounded per run; the rest wait for the next run.
  const lapsed = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.source, 'curated'), eq(jobs.status, 'open'), lte(jobs.closesAt, dayEnded)))
    .limit(LAPSED_PER_RUN);
  for (const job of lapsed) {
    if (Date.now() - started > budget / 3) break;
    if (await close(job.id, AUTO_CLOSED.closingDate, lte(jobs.closesAt, dayEnded), { reason: 'closing_date' })) result.closedByDate += 1;
  }

  const due = await db
    .select({ id: jobs.id, sourceUrl: jobs.sourceUrl })
    .from(jobs)
    .where(and(eq(jobs.source, 'curated'), eq(jobs.status, 'open'), isNotNull(jobs.sourceUrl), gt(jobs.expiresAt, now)))
    .orderBy(sql`${jobs.sourceAttemptedAt} asc nulls first`, asc(jobs.createdAt))
    .limit(options.limit ?? FRESHNESS_BATCH);

  let next = 0;
  const worker = async () => {
    while (next < due.length && Date.now() - started < budget - PER_PAGE_TIMEOUT_MS) {
      const job = due[next++]!;
      const outcome = await checkAdvert(job.sourceUrl!, options.fetcher);
      const at = new Date();
      result.checked += 1;
      if (outcome.kind === 'reachable') {
        await db.update(jobs).set({ sourceCheckedAt: at, sourceAttemptedAt: at, sourceMisses: 0 }).where(and(eq(jobs.id, job.id), eq(jobs.status, 'open')));
        result.stillOpen += 1;
        continue;
      }
      if (outcome.kind === 'unreachable') {
        // Not a verdict: record the attempt only, and break any run of misses.
        await db.update(jobs).set({ sourceAttemptedAt: at, sourceMisses: 0 }).where(and(eq(jobs.id, job.id), eq(jobs.status, 'open')));
        result.unreachable += 1;
        continue;
      }
      // Missing. Second strike only if the first verdict was at least MIN_HOURS_BETWEEN_STRIKES ago.
      const strikeAge = new Date(at.getTime() - MIN_HOURS_BETWEEN_STRIKES * HOUR_MS);
      const closed = await close(
        job.id,
        AUTO_CLOSED.advertMissing,
        and(sql`${jobs.sourceMisses} >= 1`, lte(jobs.sourceCheckedAt, strikeAge)),
        { reason: 'advert_missing', status: outcome.status, sourceUrl: job.sourceUrl },
      );
      if (closed) {
        result.closed += 1;
        continue;
      }
      // First strike starts the clock; a repeat inside the waiting time changes nothing but the attempt time.
      await db
        .update(jobs)
        .set({
          sourceAttemptedAt: at,
          sourceCheckedAt: sql`case when ${jobs.sourceMisses} >= 1 then ${jobs.sourceCheckedAt} else ${at} end`,
          sourceMisses: sql`case when ${jobs.sourceMisses} >= 1 then ${jobs.sourceMisses} else 1 end`,
        })
        .where(and(eq(jobs.id, job.id), eq(jobs.status, 'open')));
      result.missingOnce += 1;
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return result;
}
