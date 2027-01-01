/**
 * What a client can see before hiring (PDR-0067): pictures of a talent's work, checked by Levav before anyone
 * else sees them, and reviews that only the client of a paid booking can write, once. Neither one feeds WRI.
 */
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { quickworkAvailability, quickworkBookings, quickworkReviews, quickworkWorkSamples, talents, users } from '../../db/schema.js';
import { lusakaToday } from '../lib/lusakaDate.js';
import { quickworkCardLive } from '../lib/talentPhoto.js';
import { isConfirmedAdult, requireAdult } from '../lib/ageGate.js';
import { refuseContact } from '../lib/quickOffer.js';
import { emailNotice, tell } from '../lib/quickworkNotices.js';
import { MAX_SAMPLES, SampleError, processSample, sampleUrls, standingOf } from '../lib/quickworkShowcase.js';
import { requirePledge } from '../lib/requirePledge.js';
import { PHOTO_MAX_UPLOAD_BYTES, PHOTO_MIME_TYPES, approvedPhotoSha, photoUrlOrNull } from '../lib/talentPhoto.js';
import { canSeeTalent } from '../lib/talentPhotoServe.js';
import { adminProcedure, authedProcedure, router } from '../trpc.js';
import { shortText, text } from './quickwork.js';
import { record } from './quickworkBooking.js';

const MAX_BASE64 = Math.ceil(PHOTO_MAX_UPLOAD_BYTES / 3) * 4 + 8;
/** Removed ones included, so adding and removing over and over cannot fill the database or the admin's queue. */
const MAX_ADDED_PER_DAY = 12;

async function ownTalentId(userId: string) {
  const [row] = await db.select({ id: talents.id }).from(talents).where(eq(talents.userId, userId)).limit(1);
  if (!row) throw new TRPCError({ code: 'FORBIDDEN', message: 'WORK_NEEDS_PROFILE' });
  return row.id;
}

const sampleColumns = {
  id: quickworkWorkSamples.id, title: quickworkWorkSamples.title, about: quickworkWorkSamples.about, sha256: quickworkWorkSamples.sha256,
  status: quickworkWorkSamples.status, reviewNote: quickworkWorkSamples.reviewNote, createdAt: quickworkWorkSamples.createdAt,
};
const cardColumns = {
  offer: quickworkAvailability.offer, category: quickworkAvailability.category, categoryDetail: quickworkAvailability.categoryDetail,
  rateNgwee: quickworkAvailability.rateNgwee, rateUnit: quickworkAvailability.rateUnit, province: quickworkAvailability.province,
  town: quickworkAvailability.town, onSite: quickworkAvailability.onSite, remote: quickworkAvailability.remote,
  status: quickworkAvailability.status, availableUntil: quickworkAvailability.availableUntil,
};
/** In the order the person can put it right. */
function whyHidden(card: { status: string; availableUntil: string | null } | undefined, adult: boolean) {
  if (!card) return 'none' as const;
  if (card.status !== 'active') return 'paused' as const;
  if (card.availableUntil && card.availableUntil < lusakaToday()) return 'ended' as const;
  return adult ? 'other' as const : 'age' as const;
}
const present = <T extends { id: string; sha256: string }>({ sha256, ...row }: T) => ({ ...row, ...sampleUrls(row.id, sha256) });

export const quickworkShowcaseRouter = router({
  mine: authedProcedure.query(async ({ ctx }) => {
    const rows = await db.select(sampleColumns).from(quickworkWorkSamples)
      .innerJoin(talents, eq(talents.id, quickworkWorkSamples.talentId))
      .where(and(eq(talents.userId, ctx.user.userId), ne(quickworkWorkSamples.status, 'removed')))
      .orderBy(desc(quickworkWorkSamples.createdAt));
    return { max: MAX_SAMPLES, samples: rows.map(present) };
  }),

  add: authedProcedure
    .input(z.object({
      title: shortText(80),
      about: text(0, 300).optional(),
      mimeType: z.enum(PHOTO_MIME_TYPES),
      base64: z.string().min(16).max(MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      await requirePledge(ctx.user.userId);
      const talentId = await ownTalentId(ctx.user.userId);
      refuseContact(input.title, input.about);
      const room = async (runner: Pick<typeof db, 'select'>) => {
        const [now] = await runner.select({
          kept: sql<number>`(count(*) filter (where ${quickworkWorkSamples.status} <> 'removed'))::int`,
          today: sql<number>`(count(*) filter (where ${quickworkWorkSamples.createdAt} > now() - interval '1 day'))::int`,
        }).from(quickworkWorkSamples).where(eq(quickworkWorkSamples.talentId, talentId));
        if (now!.kept >= MAX_SAMPLES) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'WORK_FULL' });
        if (now!.today >= MAX_ADDED_PER_DAY) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'WORK_DAILY' });
      };
      // Cheap check first, so a refused picture is never decoded; then again under the lock.
      await room(db);
      let made;
      try {
        made = await processSample(new Uint8Array(Buffer.from(input.base64, 'base64')));
      } catch (error) {
        if (error instanceof SampleError) throw new TRPCError({ code: 'BAD_REQUEST', message: error.code });
        throw error;
      }
      return db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`work:${talentId}`}))`);
        await room(tx);
        const [row] = await tx.insert(quickworkWorkSamples).values({ talentId, title: input.title, about: input.about || null, ...made }).returning(sampleColumns);
        return present(row!);
      });
    }),

  /** Both pictures are deleted; only the line that one existed stays, for the daily limit. */
  remove: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const talentId = await ownTalentId(ctx.user.userId);
    const [row] = await db.update(quickworkWorkSamples).set({ image: null, thumb: null, status: 'removed' })
      .where(and(eq(quickworkWorkSamples.id, input.id), eq(quickworkWorkSamples.talentId, talentId), ne(quickworkWorkSamples.status, 'removed')))
      .returning({ id: quickworkWorkSamples.id });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return { removed: true as const };
  }),

  /**
   * What a client sees of one talent: face, offer, approved work and reviews, for members who can already see that
   * person. The offer itself is shown only while the card is live, except to its owner, whose preview this also is.
   */
  ofTalent: authedProcedure.input(z.object({ talentId: z.string().uuid() })).query(async ({ ctx, input }) => {
    await requirePledge(ctx.user.userId);
    const id = sql`${input.talentId}::uuid`;
    const [talent] = await db.select({
      userId: talents.userId, name: talents.name, vettingStatus: talents.vettingStatus, photoSha: approvedPhotoSha(id),
      standing: standingOf(id), live: sql<boolean>`${quickworkCardLive(input.talentId, lusakaToday())}`,
    }).from(talents).where(eq(talents.id, input.talentId)).limit(1);
    if (!talent || (talent.userId !== ctx.user.userId && !(await canSeeTalent(input.talentId, ctx.user.userId)))) throw new TRPCError({ code: 'NOT_FOUND' });
    const isMine = talent.userId === ctx.user.userId;
    const [cards, samples, reviews] = await Promise.all([
      talent.live || isMine ? db.select(cardColumns).from(quickworkAvailability).where(eq(quickworkAvailability.talentId, input.talentId)).limit(1) : [],
      db.select({ id: quickworkWorkSamples.id, title: quickworkWorkSamples.title, about: quickworkWorkSamples.about, sha256: quickworkWorkSamples.sha256 })
        .from(quickworkWorkSamples)
        .where(and(eq(quickworkWorkSamples.talentId, input.talentId), eq(quickworkWorkSamples.status, 'approved')))
        .orderBy(desc(quickworkWorkSamples.createdAt)),
      // Never who the client is or what the work was called: those belong to the two people on the booking.
      db.select({
        id: quickworkReviews.id, startedOn: quickworkReviews.startedOn, completion: quickworkReviews.completion, quality: quickworkReviews.quality,
        communication: quickworkReviews.communication, initiative: quickworkReviews.initiative, bookAgain: quickworkReviews.bookAgain,
        comment: quickworkReviews.comment, reply: quickworkReviews.reply, createdAt: quickworkReviews.createdAt, hours: quickworkBookings.hours,
      })
        .from(quickworkReviews)
        .innerJoin(quickworkBookings, eq(quickworkBookings.id, quickworkReviews.bookingId))
        .where(and(eq(quickworkReviews.talentId, input.talentId), eq(quickworkReviews.status, 'shown')))
        .orderBy(desc(quickworkReviews.createdAt))
        .limit(30),
    ]);
    const [own] = cards;
    const card = own && (({ status: _status, availableUntil: _until, ...shown }) => shown)(own);
    return {
      name: talent.name, photoUrl: photoUrlOrNull(input.talentId, talent.photoSha), verified: talent.vettingStatus === 'vetted', card: card ?? null,
      /** Only the owner is told that their card is not in Find talent, and the reason that is true. */
      hidden: isMine && !talent.live ? whyHidden(own, await isConfirmedAdult(ctx.user.userId)) : null,
      standing: talent.standing, samples: samples.map(present), reviews,
    };
  }),

  adminQueue: adminProcedure.query(async () => {
    const rows = await db.select({ ...sampleColumns, name: talents.name })
      .from(quickworkWorkSamples)
      .innerJoin(talents, eq(talents.id, quickworkWorkSamples.talentId))
      .where(eq(quickworkWorkSamples.status, 'pending'))
      .orderBy(asc(quickworkWorkSamples.createdAt))
      .limit(100);
    return rows.map(present);
  }),

  adminReview: adminProcedure
    .input(z.object({ id: z.string().uuid(), decision: z.enum(['approve', 'reject']), note: text(0, 200).optional() }))
    .mutation(async ({ ctx, input }) => {
      if (input.decision === 'reject' && !input.note) throw new TRPCError({ code: 'BAD_REQUEST', message: 'WORK_NOTE_REQUIRED' });
      const [row] = await db.update(quickworkWorkSamples)
        .set({ status: input.decision === 'approve' ? 'approved' : 'rejected', reviewNote: input.decision === 'reject' ? input.note! : null, reviewedAt: new Date(), reviewedBy: ctx.user.userId })
        .where(and(eq(quickworkWorkSamples.id, input.id), eq(quickworkWorkSamples.status, 'pending')))
        .returning({ status: quickworkWorkSamples.status });
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'WORK_CHANGED' });
      return row;
    }),
});

const points = z.number().int().min(1).max(5);

/** The review of a booking the caller was the talent for, still shown. */
async function changeAsTalent(userId: string, bookingId: string, field: 'reply' | 'report', note: string) {
  const [row] = await db.update(quickworkReviews)
    .set(field === 'reply' ? { reply: note, repliedAt: new Date() } : { reportNote: note, reportedAt: new Date() })
    .where(and(
      eq(quickworkReviews.bookingId, bookingId), eq(quickworkReviews.status, 'shown'),
      isNull(field === 'reply' ? quickworkReviews.repliedAt : quickworkReviews.reportedAt),
      sql`exists (select 1 from quickwork_bookings b where b.id = ${bookingId}::uuid and b.talent_user_id = ${userId}::uuid)`,
    ))
    .returning({ id: quickworkReviews.id });
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'REVIEW_UNAVAILABLE' });
  return { saved: true as const };
}

export const quickworkReviewsRouter = router({
  give: authedProcedure
    .input(z.object({
      bookingId: z.string().uuid(),
      startedOn: z.enum(['on_time', 'little_late', 'late']),
      completion: z.enum(['fully', 'mostly', 'partly', 'not_done']),
      quality: points, communication: points, initiative: points,
      bookAgain: z.boolean(),
      comment: text(0, 600).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      // Other clients read this before they have booked.
      refuseContact(input.comment);
      const { bookingId, comment, ...answers } = input;
      const notice = await db.transaction(async (tx) => {
        const [booking] = await tx.select({ clientUserId: quickworkBookings.clientUserId, talentUserId: quickworkBookings.talentUserId, talentId: quickworkBookings.talentId, status: quickworkBookings.status })
          .from(quickworkBookings).where(eq(quickworkBookings.id, bookingId)).for('update').limit(1);
        if (!booking || booking.clientUserId !== ctx.user.userId) throw new TRPCError({ code: 'NOT_FOUND', message: 'REVIEW_UNAVAILABLE' });
        if (booking.status !== 'paid') throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'REVIEW_NOT_PAID' });
        const [row] = await tx.insert(quickworkReviews)
          .values({ bookingId, clientUserId: ctx.user.userId, talentId: booking.talentId, ...answers, comment: comment || null })
          .onConflictDoNothing({ target: quickworkReviews.bookingId }).returning({ id: quickworkReviews.id });
        if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'REVIEW_DONE' });
        await record(tx, bookingId, ctx.user.userId, 'reviewed', { reviewId: row.id, ...answers });
        return tell(tx, { userId: booking.talentUserId, actorUserId: ctx.user.userId, kind: 'review_received', bookingId });
      });
      emailNotice(notice);
      return { saved: true as const };
    }),

  /** One public answer from the talent. */
  reply: authedProcedure.input(z.object({ bookingId: z.string().uuid(), reply: text(2, 400) })).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    refuseContact(input.reply);
    return changeAsTalent(ctx.user.userId, input.bookingId, 'reply', input.reply);
  }),

  /** The talent asks Levav to check a review they say is untrue or unfair. It stays up until somebody has looked. */
  report: authedProcedure.input(z.object({ bookingId: z.string().uuid(), note: text(10, 400) })).mutation(({ ctx, input }) =>
    changeAsTalent(ctx.user.userId, input.bookingId, 'report', input.note)),

  adminReported: adminProcedure.query(() =>
    db.select({
      id: quickworkReviews.id, talentName: talents.name, clientEmail: users.email, title: quickworkBookings.title, startedOn: quickworkReviews.startedOn,
      completion: quickworkReviews.completion, quality: quickworkReviews.quality, communication: quickworkReviews.communication, initiative: quickworkReviews.initiative,
      bookAgain: quickworkReviews.bookAgain, comment: quickworkReviews.comment, reply: quickworkReviews.reply, reportNote: quickworkReviews.reportNote,
      createdAt: quickworkReviews.createdAt, checkedInAt: quickworkBookings.startedAt, startsAt: quickworkBookings.startsAt, reportedAt: quickworkReviews.reportedAt,
    })
      .from(quickworkReviews)
      .innerJoin(quickworkBookings, eq(quickworkBookings.id, quickworkReviews.bookingId))
      .innerJoin(talents, eq(talents.id, quickworkReviews.talentId))
      .innerJoin(users, eq(users.id, quickworkReviews.clientUserId))
      .where(and(isNotNull(quickworkReviews.reportedAt), isNull(quickworkReviews.decidedAt)))
      .orderBy(asc(quickworkReviews.reportedAt))
      .limit(100)),

  /** Keep it up, or take it down. The talent reads the reason; the client reads it only when the review comes down. Nobody decides their own. */
  adminDecide: adminProcedure
    .input(z.object({ id: z.string().uuid(), decision: z.enum(['keep', 'remove']), note: text(5, 200) }))
    .mutation(async ({ ctx, input }) => {
      const [own] = await db.select({ id: quickworkReviews.id }).from(quickworkReviews)
        .innerJoin(quickworkBookings, eq(quickworkBookings.id, quickworkReviews.bookingId))
        .where(and(eq(quickworkReviews.id, input.id), or(eq(quickworkBookings.talentUserId, ctx.user.userId), eq(quickworkBookings.clientUserId, ctx.user.userId)))).limit(1);
      if (own) throw new TRPCError({ code: 'FORBIDDEN', message: 'REVIEW_OWN' });
      const [row] = await db.update(quickworkReviews)
        .set({ status: input.decision === 'keep' ? 'shown' : 'removed', decisionNote: input.note, decidedAt: new Date(), decidedBy: ctx.user.userId })
        .where(and(eq(quickworkReviews.id, input.id), isNotNull(quickworkReviews.reportedAt), isNull(quickworkReviews.decidedAt)))
        .returning({ status: quickworkReviews.status });
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'REVIEW_DECIDED' });
      return row;
    }),
});
