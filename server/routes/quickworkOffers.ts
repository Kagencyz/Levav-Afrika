/**
 * QuickOffer (PDR-0063): talent answer a posted task with a price for the whole job, a start and a message.
 * Only the client who posted it sees the offers, and each talent sees only their own. The client chooses in
 * booking.chooseOffer, which makes it an ordinary QuickWork agreement.
 */
import { TRPCError } from '@trpc/server';
import { and, count, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { careerRoles, quickworkBookings, quickworkOffers, quickworkTasks, talents } from '../../db/schema.js';
import { confirmedAdult, requireAdult } from '../lib/ageGate.js';
import { lusakaToday } from '../lib/lusakaDate.js';
import { emailNotice, tell } from '../lib/quickworkNotices.js';
import { bookableStart, refuseContact } from '../lib/quickOffer.js';
import { MIN_PRICE_KWACHA } from '../lib/quickworkAgreement.js';
import { approvedPhotoSha, photoUrlOrNull } from '../lib/talentPhoto.js';
import { cardSamples, standingOf, withUrls } from '../lib/quickworkShowcase.js';
import { authedProcedure, router } from '../trpc.js';
import { MAX_OPEN_TASKS, isoDate, kwacha, requireQuickworkTalent, text, time, toNgwee } from './quickwork.js';

/** Offers one talent may have waiting, and offers one task may gather. */
const MAX_WAITING = 20;
const MAX_PER_TASK = 30;

const offerInput = z.object({
  taskId: z.string().uuid(),
  /** Kwacha for the whole task. */
  price: kwacha,
  date: isoDate,
  time,
  message: text(20, 600),
});

type State = 'sent' | 'lapsed' | 'withdrawn' | 'chosen' | 'agreed' | 'declined' | 'closed';

/** Where an offer stands, worked out from the offer, its booking and its task. */
function stateOf(row: { status: 'sent' | 'withdrawn'; taskStatus: 'open' | 'closed'; bookingStatus: string | null; bookingStartsAt: Date | null; startsAt: Date; taskStartsOn: string }): State {
  if (row.bookingStatus === 'requested' && row.bookingStartsAt && row.bookingStartsAt.getTime() > Date.now()) return 'chosen';
  if (row.bookingStatus === 'declined') return 'declined';
  if (row.bookingStatus && !['requested', 'cancelled', 'no_show'].includes(row.bookingStatus)) return 'agreed';
  if (row.status === 'withdrawn') return 'withdrawn';
  if (row.taskStatus === 'closed') return 'closed';
  if (bookableStart(row.startsAt)) return 'sent';
  // Once the task's own day has gone it takes no changes, so nobody is asked to make one.
  return row.taskStartsOn < lusakaToday() ? 'closed' : 'lapsed';
}

const offerColumns = {
  id: quickworkOffers.id,
  taskId: quickworkOffers.taskId,
  priceNgwee: quickworkOffers.priceNgwee,
  startsAt: quickworkOffers.startsAt,
  message: quickworkOffers.message,
  status: quickworkOffers.status,
  taskStatus: quickworkTasks.status,
  taskStartsOn: quickworkTasks.startsOn,
  bookingStatus: quickworkBookings.status,
  bookingStartsAt: quickworkBookings.startsAt,
};
const shape = <T extends { status: 'sent' | 'withdrawn'; taskStatus: 'open' | 'closed'; bookingStatus: string | null; bookingStartsAt: Date | null; startsAt: Date; taskStartsOn: string }>({ status, taskStatus, taskStartsOn, bookingStatus, bookingStartsAt, ...rest }: T) =>
  ({ ...rest, state: stateOf({ status, taskStatus, bookingStatus, bookingStartsAt, startsAt: rest.startsAt, taskStartsOn }) });

/** A client's request from this offer is waiting for the talent's signature, or was signed. */
const held = sql`exists (select 1 from quickwork_bookings b where b.id = ${quickworkOffers.bookingId} and (b.status in ('accepted', 'started', 'done', 'completed', 'paid') or (b.status = 'requested' and b.starts_at > now())))`;

export const quickworkOffersRouter = router({
  /** Sends an offer, or changes the one already sent. */
  send: authedProcedure.input(offerInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const talentId = await requireQuickworkTalent(ctx.user.userId);
    if (input.price < MIN_PRICE_KWACHA) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'QW_PRICE_MIN' });
    const startsAt = new Date(`${input.date}T${input.time}:00+02:00`);
    if (!bookableStart(startsAt)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_BOOK_TIME' });
    refuseContact(input.message);
    const saved = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`qw-offers:${ctx.user.userId}`}))`);
      // Locked, so offers cannot pass the limit together or arrive as the client closes the task.
      const [task] = await tx
        .select({ id: quickworkTasks.id, clientUserId: quickworkTasks.clientUserId })
        .from(quickworkTasks)
        .where(and(eq(quickworkTasks.id, input.taskId), eq(quickworkTasks.status, 'open'), sql`${quickworkTasks.startsOn} >= ${lusakaToday()}::date`, confirmedAdult(quickworkTasks.clientUserId)))
        .for('update')
        .limit(1);
      if (!task) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_OFFER_TASK' });
      if (task.clientUserId === ctx.user.userId) throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_OFFER_SELF' });
      const [mine] = await tx
        .select({ id: quickworkOffers.id, status: quickworkOffers.status, held: sql<boolean>`${held}` })
        .from(quickworkOffers)
        .where(and(eq(quickworkOffers.taskId, task.id), eq(quickworkOffers.talentUserId, ctx.user.userId)))
        .for('update')
        .limit(1);
      if (mine?.held) throw new TRPCError({ code: 'CONFLICT', message: 'QW_OFFER_CHOSEN' });
      if (mine?.status !== 'sent') {
        const [[{ waiting = 0 } = {}], [{ onTask = 0 } = {}]] = [
          await tx.select({ waiting: count() }).from(quickworkOffers).innerJoin(quickworkTasks, eq(quickworkTasks.id, quickworkOffers.taskId))
            .where(and(eq(quickworkOffers.talentUserId, ctx.user.userId), eq(quickworkOffers.status, 'sent'), eq(quickworkTasks.status, 'open'), sql`${quickworkTasks.startsOn} >= ${lusakaToday()}::date`)),
          await tx.select({ onTask: count() }).from(quickworkOffers).where(and(eq(quickworkOffers.taskId, task.id), eq(quickworkOffers.status, 'sent'))),
        ];
        if (Number(waiting) >= MAX_WAITING) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_OFFER_TOO_MANY' });
        if (Number(onTask) >= MAX_PER_TASK) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_OFFER_FULL' });
      }
      const values = { priceNgwee: toNgwee(input.price), startsAt, message: input.message, status: 'sent' as const, updatedAt: new Date() };
      const [row] = await tx
        .insert(quickworkOffers)
        .values({ taskId: task.id, talentId, talentUserId: ctx.user.userId, ...values })
        .onConflictDoUpdate({ target: [quickworkOffers.taskId, quickworkOffers.talentUserId], set: { ...values, bookingId: null } })
        .returning({ id: quickworkOffers.id });
      const changed = mine?.status === 'sent';
      const notice = changed ? null : await tell(tx, { userId: task.clientUserId, actorUserId: ctx.user.userId, kind: 'offer_received', taskId: task.id });
      return { id: row!.id, changed, notice };
    });
    emailNotice(saved.notice);
    return { id: saved.id, changed: saved.changed };
  }),

  withdraw: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) =>
    db.transaction(async (tx) => {
      const mine = and(eq(quickworkOffers.id, input.id), eq(quickworkOffers.talentUserId, ctx.user.userId));
      // Waits for a choice that is being made on this task, and only then reads whether this offer was it.
      await tx.select({ id: quickworkTasks.id }).from(quickworkTasks).where(sql`${quickworkTasks.id} in (select o.task_id from quickwork_offers o where o.id = ${input.id}::uuid and o.talent_user_id = ${ctx.user.userId}::uuid)`).for('update');
      const [row] = await tx.select({ id: quickworkOffers.id, status: quickworkOffers.status, held: sql<boolean>`${held}` }).from(quickworkOffers).where(mine).for('update').limit(1);
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_OFFER_GONE' });
      if (row.held) throw new TRPCError({ code: 'CONFLICT', message: 'QW_OFFER_CHOSEN' });
      if (row.status === 'sent') await tx.update(quickworkOffers).set({ status: 'withdrawn', updatedAt: new Date() }).where(eq(quickworkOffers.id, row.id));
      return { id: row.id };
    })),

  /** The caller's own offers, newest first, with the task each one answers. */
  mine: authedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select({ ...offerColumns, taskTitle: quickworkTasks.title, budgetNgwee: quickworkTasks.budgetNgwee, budgetUnit: quickworkTasks.budgetUnit })
      .from(quickworkOffers)
      .innerJoin(quickworkTasks, eq(quickworkTasks.id, quickworkOffers.taskId))
      .leftJoin(quickworkBookings, eq(quickworkBookings.id, quickworkOffers.bookingId))
      .where(eq(quickworkOffers.talentUserId, ctx.user.userId))
      .orderBy(desc(quickworkOffers.updatedAt))
      .limit(100);
    return rows.map(shape);
  }),

  /**
   * The offers on the caller's own open tasks. Experience on QuickWork leads and price never decides the
   * order, so the cheapest is not put first.
   */
  onMyTasks: authedProcedure.query(async ({ ctx }) => {
    const completed = sql<number>`(select count(*)::int from quickwork_bookings past where past.talent_user_id = ${quickworkOffers.talentUserId} and past.status = 'paid')`;
    const rows = await db
      .select({
        ...offerColumns,
        talentId: talents.id,
        name: talents.name,
        roleName: careerRoles.name,
        completed,
        photoSha: approvedPhotoSha(talents.id),
        standing: standingOf(talents.id),
        samples: cardSamples(talents.id),
      })
      .from(quickworkOffers)
      .innerJoin(quickworkTasks, eq(quickworkTasks.id, quickworkOffers.taskId))
      .innerJoin(talents, eq(talents.id, quickworkOffers.talentId))
      .leftJoin(careerRoles, eq(careerRoles.id, talents.roleId))
      .leftJoin(quickworkBookings, eq(quickworkBookings.id, quickworkOffers.bookingId))
      .where(and(eq(quickworkTasks.clientUserId, ctx.user.userId), eq(quickworkTasks.status, 'open'), eq(quickworkOffers.status, 'sent'), eq(talents.vettingStatus, 'vetted'), confirmedAdult(talents.userId)))
      .orderBy(desc(completed), quickworkOffers.createdAt)
      // Every offer there can be: both limits are enforced when a task is posted and an offer is sent.
      .limit(MAX_OPEN_TASKS * MAX_PER_TASK);
    return rows.map(({ photoSha, samples, ...row }) => ({ ...shape(row), samples: withUrls(samples), photoUrl: photoUrlOrNull(row.talentId, photoSha) }));
  }),
});
