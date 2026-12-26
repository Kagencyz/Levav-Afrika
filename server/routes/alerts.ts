// PDR-0046: what is new for a member. New matches are worked out when they look, so an alert is never
// older than the board; each job is announced once. Other people waiting on them are counted live.
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { contactRequests, jobs, jobTracker, matchAlerts, organizations, talents } from '../../db/schema.js';
import { cardColumns, publiclyVisible } from '../lib/jobsQuery.js';
import { findMatches } from '../lib/myMatches.js';
import { authedProcedure, router } from '../trpc.js';

const LIST_LIMIT = 40;

/** Records matches the member has not been told about. Two tabs at once cannot announce a job twice. */
async function syncMatches(userId: string) {
  const found = await findMatches(userId);
  if (found.state !== 'ok' || found.matches.length === 0) return found;
  const ids = found.matches.map((match) => match.job.id);
  const known = await db.select({ jobId: matchAlerts.jobId }).from(matchAlerts).where(and(eq(matchAlerts.userId, userId), inArray(matchAlerts.jobId, ids)));
  const seen = new Set(known.map((row) => row.jobId));
  const fresh = ids.filter((id) => !seen.has(id));
  if (fresh.length > 0) await db.insert(matchAlerts).values(fresh.map((jobId) => ({ userId, jobId }))).onConflictDoNothing();
  return found;
}

/** Only jobs still open, and not ones the member is already tracking. */
const openAlerts = (userId: string) => and(eq(matchAlerts.userId, userId), publiclyVisible(new Date()), isNull(jobTracker.id));
const trackedByMember = (userId: string) => and(eq(jobTracker.jobId, matchAlerts.jobId), eq(jobTracker.userId, userId));

const requestsWaiting = async (userId: string) => {
  const [row] = await db.select({ total: count() }).from(contactRequests)
    .innerJoin(talents, eq(talents.id, contactRequests.talentId))
    .where(and(eq(talents.userId, userId), eq(contactRequests.status, 'pending')));
  return Number(row?.total ?? 0);
};

export const alertsRouter = router({
  /** For the bell. */
  summary: authedProcedure.query(async ({ ctx }) => {
    const { userId } = ctx.user;
    await syncMatches(userId);
    const [[fresh], requests] = await Promise.all([
      db.select({ total: count() }).from(matchAlerts).innerJoin(jobs, eq(jobs.id, matchAlerts.jobId)).leftJoin(jobTracker, trackedByMember(userId))
        .where(and(openAlerts(userId), isNull(matchAlerts.seenAt))),
      requestsWaiting(userId),
    ]);
    return { newMatches: Number(fresh?.total ?? 0), requests };
  }),

  list: authedProcedure.query(async ({ ctx }) => {
    const { userId } = ctx.user;
    const found = await syncMatches(userId);
    const [rows, requests] = await Promise.all([
      db.select({ alertId: matchAlerts.id, seenAt: matchAlerts.seenAt, createdAt: matchAlerts.createdAt, job: cardColumns })
        .from(matchAlerts).innerJoin(jobs, eq(jobs.id, matchAlerts.jobId)).leftJoin(organizations, eq(organizations.id, jobs.organizationId)).leftJoin(jobTracker, trackedByMember(userId))
        .where(openAlerts(userId)).orderBy(desc(matchAlerts.createdAt), desc(jobs.publishedAt)).limit(LIST_LIMIT),
      requestsWaiting(userId),
    ]);
    const reasons = new Map(found.state === 'ok' ? found.matches.map((match) => [match.job.id, match.reasons[0] ?? null]) : []);
    return { state: found.state, requests, matches: rows.map((row) => ({ ...row, reason: reasons.get(row.job.id) ?? null })) };
  }),

  /** Marks what was on the member's screen as seen; only their own rows can change. */
  markSeen: authedProcedure.input(z.object({ alertIds: z.array(z.string().uuid()).min(1).max(LIST_LIMIT) }).strict()).mutation(async ({ ctx, input }) => {
    await db.update(matchAlerts).set({ seenAt: new Date() }).where(and(eq(matchAlerts.userId, ctx.user.userId), inArray(matchAlerts.id, input.alertIds), isNull(matchAlerts.seenAt)));
    return { ok: true };
  }),
});
