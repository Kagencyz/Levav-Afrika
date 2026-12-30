/**
 * QuickWork bookings (PDR-0033 §5, PDR-0036). A client with a verified phone books a talent whose
 * card is live; the task card both sign is the agreement (PDR-0041). The two people pay each other
 * directly: a down payment before work and the balance after. Levav never holds money. Every change is a conditional update
 * (only from the states it is allowed from) plus a row in the insert-only event log, in one
 * transaction, so two taps or two people can never move a booking twice.
 */
import { confirmedAdult, requireAdult } from '../lib/ageGate.js';
import { ageConfirmations } from '../../db/schema.js';
import { alias } from 'drizzle-orm/pg-core';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import {
  phoneVerifications, quickworkAvailability, quickworkBookingEvents, quickworkBookings, quickworkOffers, quickworkReviews, quickworkTasks, talents, users,
} from '../../db/schema.js';
import { ZAMBIA_PROVINCES } from '../lib/jobsCatalog.js';
import { lusakaToday } from '../lib/lusakaDate.js';
import { normaliseZambianMobile } from '../lib/payments/money.js';
import { AGREEMENT_VERSION, MIN_PRICE_KWACHA, cleanSignature, depositFor, isSignature } from '../lib/quickworkAgreement.js';
import { notify, smsSender } from '../lib/sms/index.js';
import { SMS_TEXT } from '../lib/sms/messages.js';
import { emailNotice, tell, type NoticeKind } from '../lib/quickworkNotices.js';
import { requirePledge } from '../lib/requirePledge.js';
import { bookableStart, hasContact, refuseContact, taskTaken } from '../lib/quickOffer.js';
import { quickworkCardLive, quickworkEligible } from '../lib/talentPhoto.js';
import { authedProcedure, router } from '../trpc.js';
import { verifiedPhone } from './phone.js';
import { isoDate, kwacha, shortText, text, time, toNgwee } from './quickwork.js';

const HOUR = 60 * 60 * 1000;
/** Cancelling later than this before the start is recorded as late (PDR-0036 §2). */
const FREE_CANCEL_HOURS = 24;
/** The talent can check in from an hour before the start until the booked time ends. */
const CHECK_IN_EARLY_HOURS = 1;
/** The client can record a no-show once this long after the start has passed with no check-in. */
const NO_SHOW_GRACE_HOURS = 2;
const MAX_OPEN_REQUESTS = 10;
/** Requests a client may send in a day, cancelled ones included, so the request SMS cannot be used to pester. */
const MAX_REQUESTS_PER_DAY = 20;
/** Request texts a talent receives in a day; past this they still see requests in QuickWork. */
const MAX_REQUEST_SMS_PER_TALENT_DAY = 10;
const LIVE: Status[] = ['accepted', 'started', 'done', 'completed', 'paid'];

type Status = (typeof quickworkBookings.$inferSelect)['status'];
type Review = typeof quickworkReviews.$inferSelect;
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const signature = shortText(120).refine(isSignature, 'Not a name').transform(cleanSignature);

const bookingInput = z
  .object({
    talentId: z.string().uuid(),
    taskId: z.string().uuid().optional(),
    title: shortText(160),
    details: text(20, 4000),
    doneMeans: text(10, 600),
    /** Date and time in Lusaka (UTC+2 all year). */
    date: isoDate,
    time,
    hours: z.number().int().min(1).max(744),
    province: z.enum(ZAMBIA_PROVINCES).nullish(),
    town: text(0, 120).nullish(),
    remote: z.boolean().default(false),
    /** The whole price for the job, so the down payment and the balance are never in doubt (PDR-0041). */
    price: kwacha,
    /** The client's full name, typed as their signature on the agreement shown. */
    signedName: signature,
    /** The terms on the signer's screen. A page left open across a change of terms cannot sign the new ones. */
    agreementVersion: z.string().max(40),
    /** Used only while SMS checks are off. */
    phone: z.string().trim().max(40).optional(),
  })
  .refine((value) => value.remote || Boolean(value.province), { message: 'Choose a province or remote', path: ['province'] });

const idInput = z.object({ id: z.string().uuid() });
const lusakaInstant = (date: string, clock: string) => new Date(`${date}T${clock}:00+02:00`);
const NO_NAME = 'A Levav member';
/** The talent reads this before signing, so a name with a number or address in it is not shown. */
const firstName = (name: string | null | undefined) => {
  const first = (name ?? '').trim().split(/\s+/)[0] ?? '';
  return !first || hasContact(name ?? '') || /\d{4}/.test(first) ? NO_NAME : first;
};

function nationalPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  try {
    return normaliseZambianMobile(raw).phone;
  } catch {
    return null;
  }
}

export async function record(tx: Tx, bookingId: string, actorUserId: string, event: string, detail?: Record<string, unknown>) {
  await tx.insert(quickworkBookingEvents).values({ bookingId, actorUserId, event, detail: detail ?? null });
}

/**
 * Moves one booking the caller is party to, only from the allowed states. A booking that is not
 * the caller's is NOT_FOUND; a booking in the wrong state is CONFLICT with the current state.
 */
async function move(
  userId: string,
  id: string,
  role: 'client' | 'talent' | 'either',
  from: Status[],
  change: (row: typeof quickworkBookings.$inferSelect, now: Date) => Partial<typeof quickworkBookings.$inferInsert> | string,
  event: string,
  /** What the other person hears about this step. */
  tells: NoticeKind | ((row: typeof quickworkBookings.$inferSelect) => NoticeKind) | null,
  checkCounterpart = true,
  detail: (row: typeof quickworkBookings.$inferSelect) => Record<string, unknown> = () => ({}),
  also: (tx: Tx, row: typeof quickworkBookings.$inferSelect) => Promise<unknown> = async () => undefined,
) {
  const moved = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(quickworkBookings).where(eq(quickworkBookings.id, id)).for('update').limit(1);
    const isClient = row?.clientUserId === userId;
    const isTalent = row?.talentUserId === userId;
    if (!row || (role === 'client' && !isClient) || (role === 'talent' && !isTalent) || (role === 'either' && !isClient && !isTalent)) {
      throw new TRPCError({ code: 'NOT_FOUND' });
    }
    // Neither party can progress a booking while the other has not confirmed their age (PDR-0037).
    if (checkCounterpart) {
      const counterpart = isClient ? row.talentUserId : row.clientUserId;
      const [confirmed] = await tx.select({ id: ageConfirmations.userId }).from(ageConfirmations).where(eq(ageConfirmations.userId, counterpart)).limit(1);
      if (!confirmed) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_BOOKING_UNAVAILABLE' });
    }
    if (!from.includes(row.status)) throw new TRPCError({ code: 'CONFLICT', message: `QW_BOOKING_${row.status.toUpperCase()}` });
    const now = new Date();
    const set = change(row, now);
    if (typeof set === 'string') throw new TRPCError({ code: 'PRECONDITION_FAILED', message: set });
    const [updated] = await tx.update(quickworkBookings).set({ ...set, updatedAt: now }).where(eq(quickworkBookings.id, id)).returning();
    await record(tx, id, userId, event, { from: row.status, to: updated!.status, ...detail(updated!) });
    await also(tx, updated!);
    const kind = typeof tells === 'function' ? tells(updated!) : tells;
    const notice = kind && await tell(tx, { userId: isClient ? row.talentUserId : row.clientUserId, actorUserId: userId, kind, bookingId: id });
    return { row: updated!, notice };
  });
  emailNotice(moved.notice);
  return moved.row;
}

const takeOfferBack = (tx: Tx, bookingId: string) =>
  tx.update(quickworkOffers).set({ status: 'withdrawn', updatedAt: new Date() }).where(eq(quickworkOffers.bookingId, bookingId));

/** What was signed, copied into the insert-only log so the record does not rest on one editable row. */
const signedDetail = (row: typeof quickworkBookings.$inferSelect, by: 'client' | 'talent') => ({
  agreementVersion: row.agreementVersion,
  signedName: by === 'client' ? row.clientSignedName : row.talentSignedName,
  priceNgwee: row.priceNgwee,
  depositNgwee: row.depositNgwee,
});

/** Agreed, but the talent has not yet said that the down payment arrived. */
const depositOutstanding = (row: typeof quickworkBookings.$inferSelect) => row.depositNgwee !== null && !row.depositReceivedAt;

/** The down payment is stuck on the other side: not sent yet (talent waits), or sent and not confirmed (client waits). */
const waitingOnOther = (row: typeof quickworkBookings.$inferSelect, role: 'client' | 'talent') =>
  depositOutstanding(row) && (role === 'talent' ? !row.depositPaidAt : Boolean(row.depositPaidAt));

/** The talent confirmed the down payment only after the agreed start, so the agreed time no longer binds anyone. */
const timeLapsed = (row: typeof quickworkBookings.$inferSelect) =>
  Boolean(row.depositReceivedAt && row.depositReceivedAt.getTime() > row.startsAt.getTime());
/** Check-in closes when the booked time ends, or 14 days after a late confirmation, so a new time can be agreed. */
const lastCheckIn = (row: typeof quickworkBookings.$inferSelect) =>
  timeLapsed(row) ? row.depositReceivedAt!.getTime() + 14 * 24 * HOUR : row.startsAt.getTime() + row.hours * HOUR;
/** The client may say that nobody came until they have confirmed an arrival, whatever the talent tapped. */
const noShowFrom = (row: typeof quickworkBookings.$inferSelect) =>
  (timeLapsed(row) && row.startedAt ? row.startedAt : row.startsAt).getTime() + NO_SHOW_GRACE_HOURS * HOUR;
/** Money may have moved on a booking that then ended: both people still need to reach each other. */
const moneyUnsettled = (row: typeof quickworkBookings.$inferSelect) =>
  (row.status === 'cancelled' || row.status === 'no_show') && Boolean(row.depositPaidAt || row.depositReceivedAt);

/** After a check-in the report must come within a day of the booked time ending, so finished work cannot be undone later. */
const noShowUntil = (row: typeof quickworkBookings.$inferSelect) =>
  row.startedAt ? (timeLapsed(row) ? row.startedAt : row.startsAt).getTime() + (row.hours + 24) * HOUR : Infinity;

/**
 * Who should have the down payment on a booking that ended early, exactly as `agreement.term.cancel`
 * says. This is about the money: whether a cancellation counts as late on a record is a separate rule.
 */
function depositAfterEnding(row: typeof quickworkBookings.$inferSelect): 'return' | 'keep' | 'disputed' | null {
  if (!moneyUnsettled(row)) return null;
  if (row.status === 'no_show') return row.startedAt ? 'disputed' : 'return';
  if (row.cancelledByUserId !== row.clientUserId || timeLapsed(row)) return 'return';
  const before = row.startsAt.getTime() - (row.cancelledAt?.getTime() ?? 0);
  return before >= FREE_CANCEL_HOURS * HOUR || before <= 0 ? 'return' : 'keep';
}

function view(row: typeof quickworkBookings.$inferSelect, role: 'client' | 'talent', names: { client: string; talent: string }, phones: { client: string | null; clientChecked: boolean; talent: string | null; talentChecked: boolean }, review: Review | null) {
  const now = Date.now();
  const startsAt = row.startsAt.getTime();
  const live = LIVE.includes(row.status) || moneyUnsettled(row);
  const depositDue = depositOutstanding(row);
  return {
    id: row.id,
    role,
    status: row.status,
    // A request nobody answered before the start time has lapsed (worked out, not stored).
    expired: row.status === 'requested' && startsAt <= now,
    title: row.title,
    details: row.details,
    doneMeans: row.doneMeans,
    startsAt: row.startsAt,
    hours: row.hours,
    province: row.province,
    town: row.town,
    remote: row.remote,
    priceNgwee: row.priceNgwee,
    priceUnit: row.priceUnit,
    cancellationPolicy: row.cancellationPolicy,
    agreement: row.agreementVersion && row.depositNgwee ? {
      version: row.agreementVersion,
      depositNgwee: row.depositNgwee,
      balanceNgwee: row.priceNgwee - row.depositNgwee,
      clientSignedName: row.clientSignedName,
      clientSignedAt: row.clientSignedAt,
      talentSignedName: row.talentSignedName,
      talentSignedAt: row.talentSignedAt,
      depositPaidAt: row.depositPaidAt,
      depositReceivedAt: row.depositReceivedAt,
    } : null,
    /** Levav has not checked the other person's number by SMS. */
    otherPhoneUnchecked: live && !(role === 'talent' ? phones.clientChecked : phones.talentChecked),
    /** What the signed terms say about a down payment on a booking that ended early. Levav cannot move it. */
    depositAfterEnding: depositAfterEnding(row),
    /** The talent checked in and the client says nobody came. Neither side is taken at their word. */
    disputed: row.status === 'no_show' && Boolean(row.startedAt),
    paymentRoute: row.paymentRoute,
    otherName: role === 'client' ? names.talent : names.client,
    // Numbers are exchanged only once the booking is accepted (PDR-0036 §5).
    otherPhone: live ? (role === 'client' ? phones.talent : phones.client) : null,
    declineNote: row.declineNote,
    cancelledLate: row.cancelledLate,
    cancelledByMe: row.cancelledByUserId ? row.cancelledByUserId === (role === 'client' ? row.clientUserId : row.talentUserId) : null,
    startedAt: row.startedAt,
    arrivalConfirmedAt: row.arrivalConfirmedAt,
    doneAt: row.doneAt,
    completedAt: row.completedAt,
    clientPaidAt: row.clientPaidAt,
    talentReceivedAt: row.talentReceivedAt,
    paidAt: row.paidAt,
    review: review && {
      startedOn: review.startedOn, completion: review.completion, quality: review.quality, communication: review.communication, initiative: review.initiative,
      bookAgain: review.bookAgain, comment: review.comment, createdAt: review.createdAt, reply: review.reply, removed: review.status === 'removed', decisionNote: review.status === 'removed' || role === 'talent' ? review.decisionNote : null,
      // Only the talent hears that they asked Levav to look at it.
      reported: role === 'talent' && Boolean(review.reportedAt), decided: role === 'talent' && Boolean(review.decidedAt),
    },
    /** What the caller can do now; the server checks every one of these again. */
    can: {
      respond: role === 'talent' && row.status === 'requested' && startsAt > now,
      cancel: ((row.status === 'requested' || row.status === 'accepted') && startsAt > now) || (row.status === 'accepted' && (depositDue || timeLapsed(row))),
      cancelIsLate: row.status === 'accepted' && startsAt - now < FREE_CANCEL_HOURS * HOUR && !waitingOnOther(row, role) && !timeLapsed(row),
      confirmDeposit: row.status === 'accepted' && depositDue && (role === 'talent' || !row.depositPaidAt),
      start: role === 'talent' && !depositDue && row.status === 'accepted' && now >= startsAt - CHECK_IN_EARLY_HOURS * HOUR && now <= lastCheckIn(row),
      confirmArrival: role === 'client' && row.status === 'started' && !row.arrivalConfirmedAt,
      noShow: role === 'client' && !depositDue && !row.arrivalConfirmedAt && now >= noShowFrom(row) && now <= noShowUntil(row)
        && ((row.status === 'accepted' && !timeLapsed(row)) || row.status === 'started' || row.status === 'done'),
      withdrawNoShow: role === 'client' && row.status === 'no_show' && Boolean(row.startedAt),
      done: role === 'talent' && row.status === 'started',
      complete: role === 'client' && (row.status === 'done' || row.status === 'started'),
      confirmPaid: row.status === 'completed' && (role === 'client' ? !row.clientPaidAt : !row.talentReceivedAt),
      review: role === 'client' && row.status === 'paid' && !review,
      reply: role === 'talent' && review?.status === 'shown' && !review.reply,
      report: role === 'talent' && review?.status === 'shown' && !review.reportedAt,
    },
  };
}

interface Work {
  talentId: string; taskId: string | null; title: string; details: string; doneMeans: string; startsAt: Date; hours: number;
  province: string | null; town: string | null; remote: boolean; priceNgwee: number; offerId: string | null;
}

/** Sends one signed request to one talent. `workFor` settles what is being signed, inside the same transaction. */
async function requestBooking(clientUserId: string, input: { signedName: string; agreementVersion: string; phone?: string }, workFor: (tx: Tx) => Promise<Work>) {
  await requireAdult(clientUserId);
  await requirePledge(clientUserId);
  // The talent sees this name before they sign.
  refuseContact(input.signedName);
  if (input.agreementVersion !== AGREEMENT_VERSION) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'QW_TERMS_CHANGED' });
  const checkedPhone = await verifiedPhone(clientUserId);
  // The pilot does not wait for an SMS provider: until one is connected, a number the client gives is
  // accepted and shown to the talent as unchecked. The check returns by itself once SMS works.
  const typedPhone = checkedPhone || smsSender() ? null : nationalPhone(input.phone);
  if (!checkedPhone && !typedPhone) throw new TRPCError({ code: 'FORBIDDEN', message: smsSender() ? 'PHONE_REQUIRED' : 'PHONE_INVALID' });
  const created = await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`qw-book:${clientUserId}`}))`);
    const work = await workFor(tx);
    if (work.priceNgwee < toNgwee(MIN_PRICE_KWACHA)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'QW_PRICE_MIN' });
    if (!bookableStart(work.startsAt)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_BOOK_TIME' });
    const [talent] = await tx
      .select({ id: talents.id, userId: talents.userId, name: talents.name, phone: talents.phone, minHours: quickworkAvailability.minHours, maxHours: quickworkAvailability.maxHours })
      .from(talents)
      .leftJoin(quickworkAvailability, eq(quickworkAvailability.talentId, talents.id))
      // Someone who made an offer needs no open-time card, but must still be checked, pledged and an adult.
      .where(and(eq(talents.id, work.talentId), work.offerId ? quickworkEligible(work.talentId) : quickworkCardLive(work.talentId, lusakaToday())))
      .limit(1);
    // A talent whose card is not live is simply not bookable: the same answer as a wrong id.
    if (!talent) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_BOOK_UNAVAILABLE' });
    if (talent.userId === clientUserId) throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_BOOK_SELF' });
    if (!work.offerId && ((talent.minHours && work.hours < talent.minHours) || (talent.maxHours && work.hours > talent.maxHours))) {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_BOOK_HOURS' });
    }
    if (work.taskId) {
      const [task] = await tx.select({ id: quickworkTasks.id }).from(quickworkTasks)
        .where(and(eq(quickworkTasks.id, work.taskId), eq(quickworkTasks.clientUserId, clientUserId), eq(quickworkTasks.status, 'open'))).for('update').limit(1);
      if (!task) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_BOOK_TASK' });
      // One person at a time for one task, chosen from an offer or booked directly, so nobody signs the same
      // work twice. Read after the lock, in its own statement, so it sees a request sent a moment ago.
      const { rows: [state] } = await tx.execute<{ taken: boolean }>(sql`select ${taskTaken(work.taskId)} as taken`);
      if (state?.taken) throw new TRPCError({ code: 'CONFLICT', message: 'QW_OFFER_WAITING' });
    }
    const open = await tx
      .select({ talentUserId: quickworkBookings.talentUserId })
      .from(quickworkBookings)
      .where(and(eq(quickworkBookings.clientUserId, clientUserId), eq(quickworkBookings.status, 'requested'), sql`${quickworkBookings.startsAt} > now()`));
    if (open.some((row) => row.talentUserId === talent.userId)) throw new TRPCError({ code: 'CONFLICT', message: 'QW_BOOK_PENDING' });
    if (open.length >= MAX_OPEN_REQUESTS) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_BOOK_TOO_MANY' });
    const [{ today = 0 } = {}] = await tx
      .select({ today: sql<number>`count(*)::int` })
      .from(quickworkBookings)
      .where(and(eq(quickworkBookings.clientUserId, clientUserId), sql`${quickworkBookings.createdAt} > now() - interval '1 day'`));
    if (today >= MAX_REQUESTS_PER_DAY) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_BOOK_DAILY' });
    // One text per client and talent a day, and a ceiling per talent, whatever is cancelled in between.
    const [{ pairToday = 0, talentToday = 0 } = {}] = await tx
      .select({
        pairToday: sql<number>`count(*) filter (where ${quickworkBookings.clientUserId} = ${clientUserId})::int`,
        talentToday: sql<number>`count(*)::int`,
      })
      .from(quickworkBookings)
      .where(and(eq(quickworkBookings.talentUserId, talent.userId), sql`${quickworkBookings.createdAt} > now() - interval '1 day'`));
    const textTalent = pairToday === 0 && talentToday < MAX_REQUEST_SMS_PER_TALENT_DAY;
    const [row] = await tx
      .insert(quickworkBookings)
      .values({
        clientUserId: clientUserId,
        talentId: talent.id,
        talentUserId: talent.userId,
        taskId: work.taskId,
        title: work.title,
        details: work.details,
        doneMeans: work.doneMeans,
        startsAt: work.startsAt,
        hours: work.hours,
        province: work.province,
        town: work.town,
        remote: work.remote,
        priceNgwee: work.priceNgwee,
        priceUnit: 'job',
        clientPhone: typedPhone,
        agreementVersion: AGREEMENT_VERSION,
        clientSignedName: input.signedName,
        clientSignedAt: new Date(),
        depositNgwee: depositFor(work.priceNgwee),
      })
      .returning();
    await record(tx, row!.id, clientUserId, 'requested', signedDetail(row!, 'client'));
    if (work.offerId) await tx.update(quickworkOffers).set({ bookingId: row!.id }).where(eq(quickworkOffers.id, work.offerId));
    const notice = await tell(tx, { userId: talent.userId, actorUserId: clientUserId, kind: work.offerId ? 'offer_chosen' : 'booking_requested', bookingId: row!.id });
    return { row: row!, notice, talentPhone: textTalent ? nationalPhone(talent.phone) : null };
  });
  emailNotice(created.notice);
  await notify(created.talentPhone, SMS_TEXT.bookingRequested);
  return { id: created.row.id };
}

export const quickworkBookingRouter = router({
  create: authedProcedure.input(bookingInput).mutation(async ({ ctx, input }) => {
    // The talent reads this before anyone has signed.
    refuseContact(input.title, input.details, input.doneMeans, input.town);
    const { id } = await requestBooking(ctx.user.userId, input, async () => ({
      talentId: input.talentId, taskId: input.taskId ?? null, title: input.title, details: input.details, doneMeans: input.doneMeans,
      startsAt: lusakaInstant(input.date, input.time), hours: input.hours, province: input.province ?? null, town: input.town || null,
      remote: input.remote, priceNgwee: toNgwee(input.price), offerId: null,
    }));
    return { id };
  }),

  /**
   * The client chooses a QuickOffer and signs (PDR-0063). The work comes from their task, and the price and
   * start from the offer: nothing about either is taken from the page. The talent still signs to accept.
   */
  chooseOffer: authedProcedure
    .input(z.object({
      offerId: z.string().uuid(),
      /** What the client was looking at. A talent may change an offer while the page is open. */
      priceNgwee: z.number().int().positive(),
      startsAt: z.coerce.date(),
      signedName: signature,
      agreementVersion: z.string().max(40),
      phone: z.string().trim().max(40).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const { id } = await requestBooking(ctx.user.userId, input, async (tx) => {
        const [found] = await tx.select({ taskId: quickworkOffers.taskId }).from(quickworkOffers).where(eq(quickworkOffers.id, input.offerId)).limit(1);
        if (!found) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_OFFER_GONE' });
        // The task first, then the offer: the same order as sending one, so the two never wait on each other.
        const [task] = await tx.select().from(quickworkTasks).where(and(eq(quickworkTasks.id, found.taskId), eq(quickworkTasks.clientUserId, ctx.user.userId))).for('update').limit(1);
        if (!task) throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_OFFER_GONE' });
        if (task.status !== 'open') throw new TRPCError({ code: 'CONFLICT', message: 'QW_BOOK_TASK' });
        const [offer] = await tx.select().from(quickworkOffers).where(eq(quickworkOffers.id, input.offerId)).for('update').limit(1);
        if (!offer || offer.status !== 'sent') throw new TRPCError({ code: 'NOT_FOUND', message: 'QW_OFFER_GONE' });
        if (offer.priceNgwee !== input.priceNgwee || offer.startsAt.getTime() !== input.startsAt.getTime()) throw new TRPCError({ code: 'CONFLICT', message: 'QW_OFFER_CHANGED' });
        return {
          talentId: offer.talentId, taskId: task.id, title: task.title, details: task.details, doneMeans: task.doneMeans,
          startsAt: offer.startsAt, hours: task.hours, province: task.province, town: task.town, remote: task.remote,
          priceNgwee: offer.priceNgwee, offerId: offer.id,
        };
      });
      return { id };
    }),

  mine: authedProcedure.query(async ({ ctx }) => {
    const talentCheck = alias(phoneVerifications, 'talent_check');
    const rows = await db
      .select({
        booking: quickworkBookings,
        review: quickworkReviews,
        clientName: users.name,
        talentName: talents.name,
        talentPhone: talents.phone,
        clientPhone: phoneVerifications.phone,
        talentCheckedPhone: talentCheck.phone,
      })
      .from(quickworkBookings)
      .innerJoin(users, eq(users.id, quickworkBookings.clientUserId))
      .innerJoin(talents, eq(talents.id, quickworkBookings.talentId))
      .leftJoin(phoneVerifications, eq(phoneVerifications.userId, quickworkBookings.clientUserId))
      .leftJoin(quickworkReviews, eq(quickworkReviews.bookingId, quickworkBookings.id))
      .leftJoin(talentCheck, eq(talentCheck.userId, quickworkBookings.talentUserId))
      .where(or(
        and(eq(quickworkBookings.clientUserId, ctx.user.userId), confirmedAdult(talents.userId)),
        and(eq(quickworkBookings.talentUserId, ctx.user.userId), confirmedAdult(quickworkBookings.clientUserId)),
      ))
      .orderBy(desc(quickworkBookings.startsAt))
      .limit(100);
    const items = rows.map((row) =>
      view(
        row.booking,
        row.booking.clientUserId === ctx.user.userId ? 'client' : 'talent',
        { client: firstName(row.clientName), talent: row.talentName },
        { client: row.clientPhone ?? row.booking.clientPhone, clientChecked: Boolean(row.clientPhone), talent: nationalPhone(row.talentPhone), talentChecked: Boolean(row.talentCheckedPhone) && row.talentCheckedPhone === nationalPhone(row.talentPhone) },
        row.review,
      ),
    );
    return {
      asClient: items.filter((item) => item.role === 'client'),
      asTalent: items.filter((item) => item.role === 'talent'),
      waitingForMe: items.filter((item) => item.can.respond || item.can.start || (item.can.confirmDeposit && (item.role === 'client' || Boolean(item.agreement?.depositPaidAt))) || item.can.confirmArrival || item.can.noShow || item.can.done || item.can.complete || item.can.confirmPaid).length,
    };
  }),

  respond: authedProcedure
    .input(idInput.extend({ accept: z.boolean(), note: text(0, 200).optional(), signedName: signature.optional(), agreementVersion: z.string().max(40).optional() }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      refuseContact(input.note);
      const row = await move(ctx.user.userId, input.id, 'talent', ['requested'], (current, now) => {
        if (current.startsAt.getTime() <= now.getTime()) return 'QW_BOOKING_EXPIRED';
        // Accepting is signing: the booking becomes an agreement only with both names on it.
        if (input.accept && current.agreementVersion) {
          if (!input.signedName) return 'QW_SIGN_FIRST';
          if (input.agreementVersion !== current.agreementVersion) return 'QW_TERMS_CHANGED';
        }
        return input.accept
          ? { status: 'accepted', respondedAt: now, ...(current.agreementVersion ? { talentSignedName: input.signedName, talentSignedAt: now } : {}) }
          : { status: 'declined', respondedAt: now, declineNote: input.note || null };
      }, input.accept ? 'accepted' : 'declined', input.accept ? 'booking_accepted' : 'booking_declined', true, (row) => (input.accept ? signedDetail(row, 'talent') : {}), async (tx, row) => {
        // Saying no takes the offer back too; the talent can send another.
        if (!input.accept) await takeOfferBack(tx, row.id);
        // Both have signed, so the task has its person.
        else if (row.taskId) await tx.update(quickworkTasks).set({ status: 'closed', updatedAt: new Date() }).where(and(eq(quickworkTasks.id, row.taskId), eq(quickworkTasks.status, 'open')));
      });
      if (input.accept) {
        const [client] = await db.select({ phone: phoneVerifications.phone }).from(phoneVerifications).where(eq(phoneVerifications.userId, row.clientUserId)).limit(1);
        await notify(client?.phone, SMS_TEXT.bookingAccepted);
      }
      return { status: row.status };
    }),

  cancel: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await move(ctx.user.userId, input.id, 'either', ['requested', 'accepted'], (current, now) => {
      if (current.status === 'requested' && current.startsAt.getTime() <= now.getTime()) return 'QW_BOOKING_EXPIRED';
      // After the start the outcome is a check-in or a no-show, never a cancellation (PDR-0036 §4).
      // The exception is a down payment that never came or came after the start: either side can close it.
      const loose = current.status === 'accepted' && (depositOutstanding(current) || timeLapsed(current));
      if (current.startsAt.getTime() <= now.getTime() && !loose) return 'QW_CANCEL_TOO_LATE';
      // Nobody is marked late for leaving while the down payment waits on the other person.
      const late = current.status === 'accepted' && current.startsAt.getTime() - now.getTime() < FREE_CANCEL_HOURS * HOUR
        && !timeLapsed(current) && !waitingOnOther(current, current.clientUserId === ctx.user.userId ? 'client' : 'talent');
      return { status: 'cancelled', cancelledAt: now, cancelledByUserId: ctx.user.userId, cancelledLate: late };
    }, 'cancelled', 'booking_cancelled', false, (row) => (row.depositPaidAt && !row.depositReceivedAt ? { depositDisputed: true } : {}), async (tx, row) => {
      // A talent who cancels is no longer offering to do this work.
      if (row.cancelledByUserId === row.talentUserId) await takeOfferBack(tx, row.id);
    });
    return { status: row.status, late: row.cancelledLate };
  }),

  /** PDR-0041: the client says the down payment was sent; the talent says it arrived. The talent's word opens the work. */
  confirmDeposit: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'either', ['accepted'], (current, now) => {
      if (current.depositNgwee === null) return 'QW_NO_DEPOSIT';
      const isClient = current.clientUserId === ctx.user.userId;
      if (isClient ? current.depositPaidAt : current.depositReceivedAt) return 'QW_ALREADY_CONFIRMED';
      return isClient ? { depositPaidAt: now } : { depositReceivedAt: now };
    }, 'deposit_confirmed', (row) => (row.clientUserId === ctx.user.userId ? 'deposit_sent' : 'deposit_received'), true, (row) => (timeLapsed(row) ? { confirmedAfterStart: true, markedSentBeforeStart: Boolean(row.depositPaidAt && row.depositPaidAt < row.startsAt) } : {}));
    return { status: row.status };
  }),

  start: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'talent', ['accepted'], (current, now) => {
      const startsAt = current.startsAt.getTime();
      if (depositOutstanding(current)) return 'QW_DEPOSIT_FIRST';
      if (now.getTime() < startsAt - CHECK_IN_EARLY_HOURS * HOUR) return 'QW_CHECKIN_TOO_EARLY';
      if (now.getTime() > lastCheckIn(current)) return 'QW_CHECKIN_TOO_LATE';
      return { status: 'started', startedAt: now };
    }, 'started', 'work_started');
    return { status: row.status };
  }),

  confirmArrival: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'client', ['started', 'done'], (current, now) =>
      current.arrivalConfirmedAt ? 'QW_ALREADY_CONFIRMED' : { arrivalConfirmedAt: now }, 'arrival_confirmed', null);
    return { status: row.status };
  }),

  noShow: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'client', ['accepted', 'started', 'done'], (current, now) =>
      current.arrivalConfirmedAt ? 'QW_ALREADY_CONFIRMED'
      // Without the down payment the talent was not due to come, so it can never count against them.
        : depositOutstanding(current) ? 'QW_DEPOSIT_FIRST'
        : current.status === 'accepted' && timeLapsed(current) ? 'QW_TIME_LAPSED'
        : now.getTime() < noShowFrom(current) ? 'QW_NO_SHOW_TOO_EARLY'
        : now.getTime() > noShowUntil(current) ? 'QW_NO_SHOW_TOO_LATE' : { status: 'no_show', noShowAt: now }, 'no_show', 'no_show', true, (row) => (row.startedAt ? { disputed: true } : {}));
    return { status: row.status };
  }),

  /** The client takes back "they did not come" where the talent had checked in: the booking carries on, arrival confirmed. */
  withdrawNoShow: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'client', ['no_show'], (current, now) =>
      current.startedAt ? { status: current.doneAt ? 'done' : 'started', noShowAt: null, arrivalConfirmedAt: now } : 'QW_NO_SHOW_FINAL', 'no_show_withdrawn', 'no_show_withdrawn');
    return { status: row.status };
  }),

  done: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'talent', ['started'], (_current, now) => ({ status: 'done', doneAt: now }), 'done', 'work_done');
    return { status: row.status };
  }),

  complete: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'client', ['started', 'done'], (_current, now) => ({ status: 'completed', completedAt: now }), 'completed', 'work_accepted');
    return { status: row.status };
  }),

  /** PDR-0036 §3: each side confirms the balance was paid directly; both together make it paid. */
  confirmPaid: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const row = await move(ctx.user.userId, input.id, 'either', ['completed'], (current, now) => {
      const isClient = current.clientUserId === ctx.user.userId;
      if (isClient ? current.clientPaidAt : current.talentReceivedAt) return 'QW_ALREADY_CONFIRMED';
      const clientPaidAt = isClient ? now : current.clientPaidAt;
      const talentReceivedAt = isClient ? current.talentReceivedAt : now;
      const both = Boolean(clientPaidAt && talentReceivedAt);
      return { clientPaidAt, talentReceivedAt, ...(both ? { status: 'paid' as const, paidAt: now } : {}) };
    }, 'payment_confirmed', (row) => (row.status === 'paid' ? 'payment_settled' : 'payment_confirmed'));
    return { status: row.status };
  }),
});

