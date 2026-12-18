/**
 * Phone check (PDR-0036): a 6-digit SMS code proves a member holds a Zambian mobile number.
 * One account per number. Only a keyed hash of the code is stored.
 */
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { phoneChallenges, phoneVerifications } from '../../db/schema.js';
import { env } from '../lib/env.js';
import { normaliseZambianMobile } from '../lib/payments/money.js';
import { smsSender } from '../lib/sms/index.js';
import { SMS_TEXT } from '../lib/sms/messages.js';
import { authedProcedure, router } from '../trpc.js';

const CODE_TTL_MS = 10 * 60 * 1000;
const MAX_TRIES = 5;
const MAX_SENDS_PER_USER_HOUR = 3;
const MAX_SENDS_PER_PHONE_DAY = 5;

const hashCode = (phone: string, code: string) => createHmac('sha256', env.JWT_SECRET).update(`phone:${phone}:${code}`).digest('hex');
/** 0971234567 → 097•••4567 */
export const maskPhone = (phone: string) => `${phone.slice(0, 3)}•••${phone.slice(-4)}`;

export async function verifiedPhone(userId: string): Promise<string | null> {
  const [row] = await db.select({ phone: phoneVerifications.phone }).from(phoneVerifications).where(eq(phoneVerifications.userId, userId)).limit(1);
  return row?.phone ?? null;
}

export const phoneRouter = router({
  status: authedProcedure.query(async ({ ctx }) => {
    const phone = await verifiedPhone(ctx.user.userId);
    return { verified: Boolean(phone), phone: phone ? maskPhone(phone) : null, available: smsSender() !== null };
  }),

  start: authedProcedure.input(z.object({ phone: z.string().max(40) })).mutation(async ({ ctx, input }) => {
    let phone: string;
    try {
      phone = normaliseZambianMobile(input.phone).phone;
    } catch {
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'PHONE_INVALID' });
    }
    const sender = smsSender();
    if (!sender) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'SMS_UNAVAILABLE' });
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const outcome = await db.transaction(async (tx) => {
      // Serialised per member and per number (always in that order), so both send limits hold
      // under parallel requests from one account or from many.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`phone:${ctx.user.userId}`}))`);
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`phone-number:${phone}`}))`);
      const [{ byUser = 0 } = {}] = await tx
        .select({ byUser: sql<number>`count(*)::int` })
        .from(phoneChallenges)
        .where(and(eq(phoneChallenges.userId, ctx.user.userId), gt(phoneChallenges.createdAt, sql`now() - interval '1 hour'`)));
      const [{ byPhone = 0 } = {}] = await tx
        .select({ byPhone: sql<number>`count(*)::int` })
        .from(phoneChallenges)
        .where(and(eq(phoneChallenges.phone, phone), gt(phoneChallenges.createdAt, sql`now() - interval '1 day'`)));
      if (byUser >= MAX_SENDS_PER_USER_HOUR || byPhone >= MAX_SENDS_PER_PHONE_DAY) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'PHONE_TOO_MANY' });
      // Checked after the limits, and the check itself counts as a try (a spent, unsendable
      // challenge), so nobody can test numbers in bulk to see who is on Levav.
      const [taken] = await tx.select({ userId: phoneVerifications.userId }).from(phoneVerifications).where(eq(phoneVerifications.phone, phone)).limit(1);
      if (taken && taken.userId !== ctx.user.userId) {
        await tx.insert(phoneChallenges).values({ userId: ctx.user.userId, phone: `x${phone}`.slice(0, 20), codeHash: '0'.repeat(64), expiresAt: new Date(), consumedAt: new Date() });
        return 'taken' as const;
      }
      // A new code replaces any earlier one.
      await tx.update(phoneChallenges).set({ consumedAt: new Date() }).where(and(eq(phoneChallenges.userId, ctx.user.userId), isNull(phoneChallenges.consumedAt)));
      await tx.insert(phoneChallenges).values({ userId: ctx.user.userId, phone, codeHash: hashCode(phone, code), expiresAt: new Date(Date.now() + CODE_TTL_MS) });
      return 'send' as const;
    });
    if (outcome === 'taken') throw new TRPCError({ code: 'CONFLICT', message: 'PHONE_TAKEN' });
    const sent = await sender.send(phone, SMS_TEXT.code(code));
    if (!sent.ok) {
      console.warn('[sms] code not sent', sent.reason);
      throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'SMS_FAILED' });
    }
    return { sentTo: maskPhone(phone) };
  }),

  confirm: authedProcedure.input(z.object({ code: z.string().regex(/^\d{6}$/) })).mutation(async ({ ctx, input }) => {
    return confirmCode(ctx.user.userId, input.code);
  }),
});

/** Two accounts confirming the same number at once: the unique index decides, and the loser is told the number is taken. */
const isUniqueViolation = (error: unknown): boolean => {
  for (let current = error, depth = 0; current instanceof Error && depth < 5; current = current.cause, depth += 1) {
    if ((current as { code?: unknown }).code === '23505') return true;
  }
  return false;
};

async function confirmCode(userId: string, code: string) {
  const ctx = { user: { userId } };
  const input = { code };
  try {
    return await db.transaction(async (tx) => {
      const [challenge] = await tx
        .select()
        .from(phoneChallenges)
        .where(and(eq(phoneChallenges.userId, ctx.user.userId), isNull(phoneChallenges.consumedAt), gt(phoneChallenges.expiresAt, new Date())))
        .orderBy(desc(phoneChallenges.createdAt))
        .for('update')
        .limit(1);
      if (!challenge) throw new TRPCError({ code: 'BAD_REQUEST', message: 'CODE_EXPIRED' });
      if (challenge.attempts >= MAX_TRIES) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'CODE_LOCKED' });
      const expected = Buffer.from(challenge.codeHash, 'hex');
      const given = Buffer.from(hashCode(challenge.phone, input.code), 'hex');
      if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
        await tx.update(phoneChallenges).set({ attempts: challenge.attempts + 1 }).where(eq(phoneChallenges.id, challenge.id));
        // The failed try must be saved even though the call fails, so return the error instead of throwing.
        return { ok: false as const, error: challenge.attempts + 1 >= MAX_TRIES ? ('CODE_LOCKED' as const) : ('CODE_WRONG' as const) };
      }
      const [taken] = await tx.select({ userId: phoneVerifications.userId }).from(phoneVerifications).where(eq(phoneVerifications.phone, challenge.phone)).limit(1);
      if (taken && taken.userId !== ctx.user.userId) throw new TRPCError({ code: 'CONFLICT', message: 'PHONE_TAKEN' });
      await tx.update(phoneChallenges).set({ consumedAt: new Date() }).where(eq(phoneChallenges.id, challenge.id));
      await tx
        .insert(phoneVerifications)
        .values({ userId: ctx.user.userId, phone: challenge.phone })
        .onConflictDoUpdate({ target: phoneVerifications.userId, set: { phone: challenge.phone, verifiedAt: new Date() } });
      return { ok: true as const, phone: maskPhone(challenge.phone) };
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new TRPCError({ code: 'CONFLICT', message: 'PHONE_TAKEN' });
    throw error;
  }
}
