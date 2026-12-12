// PDR-0029: keeps "every listing is still open" true. A scheduled run re-reads
// the original advert behind each open curated listing and closes the listing
// when the advert is clearly gone. No AI: only the page itself decides.
//
// Closes when:
//   - the closing date written on the listing has passed;
//   - the advert page says plainly, near its top, that it has closed or expired;
//   - the advert page answers 404 or 410 on two checks in a row (a single
//     missing page can be a site hiccup).
// Never closes because a site was slow, unreachable or refused us: those only
// count as "not checked".
import { and, asc, eq, gt, isNotNull, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { jobAuditLog, jobs } from '../../../db/schema.js';
import { FetchRefusedError, fetchPage } from './fetchPage.js';
import { htmlToText } from './html.js';

export const FRESHNESS_BATCH = 25;
/** Stored in jobs.review_note; the admin desk shows each through approved copy (jobs.admin.autoClosed.*). */
export const AUTO_CLOSED = {
  closingDate: 'AUTO_CLOSED_CLOSING_DATE',
  advertClosed: 'AUTO_CLOSED_ADVERT_CLOSED',
  advertMissing: 'AUTO_CLOSED_ADVERT_MISSING',
} as const;
const PER_PAGE_TIMEOUT_MS = 10_000;
const CONCURRENCY = 4;

/** Phrases a closed advert shows near its top. Checked only in the first part of the page. */
const CLOSED_PHRASES = new RegExp(
  [
    'this (?:job|vacancy|position|advert|posting|role|listing) (?:has )?(?:expired|closed|been filled|been closed)',
    'this (?:job|vacancy|position|advert|posting|role|listing) is (?:no longer|not) (?:available|open|accepting applications)',
    '(?:job|vacancy|position|advert|posting|listing) (?:has )?expired',
    'no longer accepting applications',
    'applications (?:for this (?:job|vacancy|position) )?(?:are |is )?(?:now )?closed',
    '(?:vacancy|position) (?:has been )?filled',
  ].join('|'),
  'i',
);
const TOP_OF_PAGE = 3_000;

export type CheckOutcome =
  | { kind: 'open' }
  | { kind: 'closed_text' }
  | { kind: 'missing'; status: number }
  | { kind: 'unreachable'; reason: string };

/** What the advert page says about itself. Pure apart from the fetch. */
export async function checkAdvert(
  url: string,
  fetcher: typeof fetchPage = fetchPage,
): Promise<CheckOutcome> {
  try {
    const page = await fetcher(url, { timeoutMs: PER_PAGE_TIMEOUT_MS });
    if (page.kind === 'html' || page.kind === 'text') {
      const raw = page.body.toString('utf8');
      const text = page.kind === 'html' ? htmlToText(raw, TOP_OF_PAGE) : raw.slice(0, TOP_OF_PAGE);
      if (CLOSED_PHRASES.test(text)) return { kind: 'closed_text' };
    }
    return { kind: 'open' };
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

async function close(jobId: string, reason: string, detail: Record<string, unknown>) {
  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(jobs)
      .set({ status: 'closed', reviewNote: reason, sourceCheckedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(jobs.id, jobId), eq(jobs.status, 'open')))
      .returning({ id: jobs.id });
    if (!row) return; // closed by someone else meanwhile
    // A system action: no human actor (actor_user_id is nullable for this reason).
    await tx.insert(jobAuditLog).values({ actorUserId: null, action: 'job.auto_close', entityType: 'job', entityId: jobId, detail });
  });
}

/** One scheduled run: the listings checked longest ago first, within a time budget. */
export async function checkListings(
  options: { limit?: number; budgetMs?: number; fetcher?: typeof fetchPage; now?: Date } = {},
): Promise<FreshnessResult> {
  const now = options.now ?? new Date();
  const started = Date.now();
  const budget = options.budgetMs ?? 45_000;
  const result: FreshnessResult = { checked: 0, stillOpen: 0, closed: 0, missingOnce: 0, unreachable: 0, closedByDate: 0 };

  // Closing dates first: no page needed.
  const lapsed = await db
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(eq(jobs.source, 'curated'), eq(jobs.status, 'open'), sql`${jobs.closesAt} < ${now}`));
  for (const job of lapsed) {
    await close(job.id, AUTO_CLOSED.closingDate, { reason: 'closing_date' });
    result.closedByDate += 1;
  }

  const due = await db
    .select({ id: jobs.id, sourceUrl: jobs.sourceUrl, sourceMisses: jobs.sourceMisses })
    .from(jobs)
    .where(and(eq(jobs.source, 'curated'), eq(jobs.status, 'open'), isNotNull(jobs.sourceUrl), gt(jobs.expiresAt, now)))
    .orderBy(sql`${jobs.sourceCheckedAt} asc nulls first`, asc(jobs.createdAt))
    .limit(options.limit ?? FRESHNESS_BATCH);

  let next = 0;
  const worker = async () => {
    while (next < due.length && Date.now() - started < budget - PER_PAGE_TIMEOUT_MS) {
      const job = due[next++]!;
      const outcome = await checkAdvert(job.sourceUrl!, options.fetcher);
      result.checked += 1;
      if (outcome.kind === 'open') {
        await db.update(jobs).set({ sourceCheckedAt: new Date(), sourceMisses: 0 }).where(eq(jobs.id, job.id));
        result.stillOpen += 1;
      } else if (outcome.kind === 'closed_text') {
        await close(job.id, AUTO_CLOSED.advertClosed, { reason: 'advert_closed', sourceUrl: job.sourceUrl });
        result.closed += 1;
      } else if (outcome.kind === 'missing') {
        if (job.sourceMisses >= 1) {
          await close(job.id, AUTO_CLOSED.advertMissing, { reason: 'advert_missing', status: outcome.status, sourceUrl: job.sourceUrl });
          result.closed += 1;
        } else {
          await db.update(jobs).set({ sourceCheckedAt: new Date(), sourceMisses: 1 }).where(eq(jobs.id, job.id));
          result.missingOnce += 1;
        }
      } else {
        // Not a verdict on the advert: leave misses alone, but move it to the back of the queue.
        await db.update(jobs).set({ sourceCheckedAt: new Date() }).where(eq(jobs.id, job.id));
        result.unreachable += 1;
      }
    }
  };
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return result;
}
