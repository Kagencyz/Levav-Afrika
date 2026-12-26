// PDR-0046: what is new for a member. The list is always the jobs that fit their profile now, so the
// bell and the page agree; a row only remembers that a job was announced and when it was seen.
import { and, count, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { contactRequests, jobTracker, matchAlerts, talents } from '../../db/schema.js';
import { findMatches } from '../lib/myMatches.js';
import { authedProcedure, router } from '../trpc.js';

const LIST_LIMIT = 100;

/** Current matches the member is not already tracking, new ones first. Two tabs at once cannot announce a job twice. */
async function currentAlerts(userId: string) {
  const found = await findMatches(userId, { limit: LIST_LIMIT });
  const ids = found.matches.map((match) => match.job.id);
  if (found.state !== 'ok' || ids.length === 0) return { state: found.state, alerts: [] };
  const mine = () => db.select({ id: matchAlerts.id, jobId: matchAlerts.jobId, seenAt: matchAlerts.seenAt }).from(matchAlerts).where(and(eq(matchAlerts.userId, userId), inArray(matchAlerts.jobId, ids)));
  const [known, tracked] = await Promise.all([
    mine(),
    db.select({ jobId: jobTracker.jobId }).from(jobTracker).where(and(eq(jobTracker.userId, userId), inArray(jobTracker.jobId, ids), isNull(jobTracker.archivedAt))),
  ]);
  const have = new Set(known.map((row) => row.jobId));
  const fresh = ids.filter((id) => !have.has(id));
  if (fresh.length > 0) await db.insert(matchAlerts).values(fresh.map((jobId) => ({ userId, jobId }))).onConflictDoNothing();
  const rows = new Map((fresh.length > 0 ? await mine() : known).map((row) => [row.jobId, row]));
  const skip = new Set(tracked.map((row) => row.jobId));
  const alerts = found.matches.flatMap(({ job, reasons }) => {
    const row = rows.get(job.id);
    return row && !skip.has(job.id) ? [{ alertId: row.id, seenAt: row.seenAt, job, reason: reasons[0] ?? null }] : [];
  });
  return { state: found.state, alerts: [...alerts.filter((alert) => !alert.seenAt), ...alerts.filter((alert) => alert.seenAt)] };
}

const requestsWaiting = async (userId: string) => {
  const [row] = await db.select({ total: count() }).from(contactRequests)
    .innerJoin(talents, eq(talents.id, contactRequests.talentId))
    .where(and(eq(talents.userId, userId), eq(contactRequests.status, 'pending')));
  return Number(row?.total ?? 0);
};

export const alertsRouter = router({
  /** For the bell. */
  summary: authedProcedure.query(async ({ ctx }) => {
    const [{ alerts }, requests] = await Promise.all([currentAlerts(ctx.user.userId), requestsWaiting(ctx.user.userId)]);
    return { newMatches: alerts.filter((alert) => !alert.seenAt).length, requests };
  }),

  list: authedProcedure.query(async ({ ctx }) => {
    const [{ state, alerts }, requests] = await Promise.all([currentAlerts(ctx.user.userId), requestsWaiting(ctx.user.userId)]);
    return { state, requests, matches: alerts };
  }),

  /** Marks what was on the member's screen as seen; only their own rows can change. */
  markSeen: authedProcedure.input(z.object({ alertIds: z.array(z.string().uuid()).min(1).max(LIST_LIMIT) }).strict()).mutation(async ({ ctx, input }) => {
    await db.update(matchAlerts).set({ seenAt: new Date() }).where(and(eq(matchAlerts.userId, ctx.user.userId), inArray(matchAlerts.id, input.alertIds), isNull(matchAlerts.seenAt)));
    return { ok: true };
  }),
});
