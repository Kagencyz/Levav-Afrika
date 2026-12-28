import { createHmac } from 'node:crypto';
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { authAttempts } from '../../db/schema.js';
import { env } from './env.js';

/**
 * Limits on guessing passwords and on asking for confirmation emails (PDR-0061). Counted in the database, so
 * every copy of the server shares one count. Keys are one-way codes: no email or address is stored.
 *
 * Limits are counted in order and stop at the first that refuses. A stranger who is already stopped therefore
 * adds nothing to the wider counts, and cannot use them to keep other people out.
 */
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
interface Limit { key: string; max: number; windowMs: number }

const code = (kind: string, value: string) => createHmac('sha256', env.JWT_SECRET).update(`auth-limit:${kind}:${value}`).digest('hex');
const knownKey = (email: string, place: string) => code('known', `${email}|${place}`);

/** Counts one try. Seconds to wait, or 0 to go ahead. */
async function count(limit: Limit): Promise<number> {
  const ends = sql`now() + ${limit.windowMs} * interval '1 millisecond'`;
  const over = sql`${authAttempts.expiresAt} <= now()`;
  const [row] = await db.insert(authAttempts).values({ key: limit.key, count: 1, expiresAt: ends })
    .onConflictDoUpdate({
      target: authAttempts.key,
      set: { count: sql`case when ${over} then 1 else least(${authAttempts.count} + 1, 1000000) end`, expiresAt: sql`case when ${over} then ${ends} else ${authAttempts.expiresAt} end` },
    })
    .returning({ count: authAttempts.count, left: sql<number>`ceil(extract(epoch from ${authAttempts.expiresAt} - now()))::int` });
  return row && row.count > limit.max ? Math.max(1, Math.min(row.left, limit.windowMs / 1000)) : 0;
}

async function uncount(limits: Limit[]): Promise<void> {
  if (limits.length) await db.update(authAttempts).set({ count: sql`greatest(${authAttempts.count} - 1, 0)` }).where(inArray(authAttempts.key, limits.map((limit) => limit.key)));
}

export interface Attempt {
  /** Seconds to wait before trying again; 0 means go ahead. */
  wait: number;
  /** The password was right: this person starts afresh, and this place is known to be theirs. */
  succeeded: () => Promise<void>;
  /** The sign-in service gave no answer: nobody's fault, so nothing counts. */
  forget: () => Promise<void>;
}

export async function signInAttempt(email: string, place: string): Promise<Attempt> {
  const pair: Limit = { key: code('pair', `${email}|${place}`), max: 8, windowMs: 15 * MINUTE };
  const counted: Limit[] = [];
  const attempt = (wait: number): Attempt => ({
    wait,
    forget: () => uncount(counted),
    succeeded: async () => {
      await uncount(counted.filter((limit) => limit !== pair));
      await db.update(authAttempts).set({ count: 0 }).where(eq(authAttempts.key, pair.key));
      if (place !== 'unknown') {
        const until = sql`now() + ${90 * DAY} * interval '1 millisecond'`;
        await db.insert(authAttempts).values({ key: knownKey(email, place), count: 0, expiresAt: until }).onConflictDoUpdate({ target: authAttempts.key, set: { expiresAt: until } });
      }
    },
  });

  const wait = await count(pair);
  if (wait) return attempt(wait);
  counted.push(pair);

  // Where this person has signed in before, only their own eight tries count. Whatever strangers do to the
  // wider counts, the owner still gets in from home.
  const known = place !== 'unknown' && (await db.select({ key: authAttempts.key }).from(authAttempts).where(and(eq(authAttempts.key, knownKey(email, place)), gt(authAttempts.expiresAt, sql`now()`))).limit(1)).length > 0;
  if (known) return attempt(0);

  const wider: Limit[] = [
    // One place trying many accounts. High, because phones on one network share an address.
    ...(place === 'unknown' ? [] : [{ key: code('place', place), max: 100, windowMs: 15 * MINUTE }]),
    // Many places trying one account.
    { key: code('email', email), max: 50, windowMs: 15 * MINUTE },
  ];
  for (const limit of wider) {
    const stop = await count(limit);
    if (stop) return attempt(stop);
    counted.push(limit);
  }
  return attempt(0);
}

/** Seconds to wait before another confirmation email or sign-up. Nobody can use this up for someone elsewhere. */
export async function confirmationWait(kind: 'register' | 'resend', email: string, place: string): Promise<number> {
  const limits: Limit[] = [
    { key: code(`${kind}-pair`, `${email}|${place}`), max: 5, windowMs: 60 * MINUTE },
    ...(place === 'unknown' ? [] : [{ key: code('confirm-place', place), max: 30, windowMs: 60 * MINUTE }]),
  ];
  for (const limit of limits) {
    const wait = await count(limit);
    if (wait) return wait;
  }
  return 0;
}

/** Run once a day: counts that have ended are of no use to anyone. */
export async function clearEndedAttempts(): Promise<number> {
  const gone = await db.delete(authAttempts).where(lt(authAttempts.expiresAt, sql`now()`)).returning({ key: authAttempts.key });
  return gone.length;
}
