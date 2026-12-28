/** PDR-0064: a member's own QuickWork notices, for the pop-up, the bell and the notifications page. */
import { and, count, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { quickworkBookings, quickworkNotices, quickworkTasks } from '../../db/schema.js';
import { noticeTab } from '../lib/quickworkNotices.js';
import { authedProcedure, router } from '../trpc.js';

const LIMIT = 50;

const rowsFor = (userId: string, unseenOnly: boolean, limit: number) =>
  db
    .select({
      id: quickworkNotices.id,
      kind: quickworkNotices.kind,
      title: sql<string>`coalesce(${quickworkBookings.title}, ${quickworkTasks.title})`,
      createdAt: quickworkNotices.createdAt,
      seenAt: quickworkNotices.seenAt,
    })
    .from(quickworkNotices)
    .leftJoin(quickworkBookings, eq(quickworkBookings.id, quickworkNotices.bookingId))
    .leftJoin(quickworkTasks, eq(quickworkTasks.id, quickworkNotices.taskId))
    .where(and(eq(quickworkNotices.userId, userId), unseenOnly ? isNull(quickworkNotices.seenAt) : undefined))
    .orderBy(desc(quickworkNotices.createdAt), desc(quickworkNotices.id))
    .limit(limit)
    .then((rows) => rows.map((row) => ({ ...row, tab: noticeTab(row.kind) })));

export const quickworkNoticesRouter = router({
  /** Asked every minute while Levav is open: small, and only what has not been seen. */
  unseen: authedProcedure.query(async ({ ctx }) => {
    const [[total], latest] = await Promise.all([
      db.select({ n: count() }).from(quickworkNotices).where(and(eq(quickworkNotices.userId, ctx.user.userId), isNull(quickworkNotices.seenAt))),
      rowsFor(ctx.user.userId, true, 5),
    ]);
    return { count: Number(total?.n ?? 0), latest };
  }),

  list: authedProcedure.query(({ ctx }) => rowsFor(ctx.user.userId, false, LIMIT)),

  markSeen: authedProcedure.input(z.object({ ids: z.array(z.string().uuid()).min(1).max(LIMIT) }).strict()).mutation(async ({ ctx, input }) => {
    await db.update(quickworkNotices).set({ seenAt: new Date() })
      .where(and(eq(quickworkNotices.userId, ctx.user.userId), inArray(quickworkNotices.id, input.ids), isNull(quickworkNotices.seenAt)));
    return { ok: true };
  }),
});
