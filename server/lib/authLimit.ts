import { createHmac } from 'node:crypto';
import { inArray, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { authAttempts } from '../../db/schema.js';
import { env } from './env.js';

/**
 * Limits on guessing passwords and on asking for confirmation emails (PDR-0061). Counted in the database, so
 * every copy of the server shares one count. Keys are one-way codes: no email or address is stored.
 */
const MINUTE = 60_000;
interface Limit { key: string; max: number; windowMs: number }

const code = (kind: string, value: string) => createHmac('sha256', env.JWT_SECRET).update(`auth-limit:${kind}:${value}`).digest('hex');

export function signInLimits(email: string, ip: string): Limit[] {
  return [
    { key: code('pair', `${email}|${ip}`), max: 8, windowMs: 15 * MINUTE },
    // Many addresses trying one account. High, so a stranger cannot easily keep the owner out.
    { key: code('email', email), max: 50, windowMs: 15 * MINUTE },
    // One address trying many accounts. High, because phones on one network share an address.
    ...(ip === 'unknown' ? [] : [{ key: code('ip', ip), max: 100, windowMs: 15 * MINUTE }]),
  ];
}

export function confirmationLimits(email: string, ip: string): Limit[] {
  return [
    { key: code('confirm-email', email), max: 5, windowMs: 60 * MINUTE },
    ...(ip === 'unknown' ? [] : [{ key: code('confirm-ip', ip), max: 30, windowMs: 60 * MINUTE }]),
  ];
}

/** Counts this try first, so tries sent together cannot slip past. Seconds to wait, or 0 to go ahead. */
export async function countAttempt(limits: Limit[]): Promise<number> {
  let wait = 0;
  // Always in one order, so two requests never wait on each other's rows.
  for (const limit of [...limits].sort((a, b) => a.key.localeCompare(b.key))) {
    const expired = sql`${authAttempts.windowStart} <= now() - ${limit.windowMs} * interval '1 millisecond'`;
    const [row] = await db.insert(authAttempts).values({ key: limit.key, count: 1 })
      .onConflictDoUpdate({
        target: authAttempts.key,
        set: {
          count: sql`case when ${expired} then 1 else least(${authAttempts.count} + 1, 1000000) end`,
          windowStart: sql`case when ${expired} then now() else ${authAttempts.windowStart} end`,
        },
      })
      .returning({ count: authAttempts.count, left: sql<number>`ceil(extract(epoch from ${authAttempts.windowStart} + ${limit.windowMs} * interval '1 millisecond' - now()))::int` });
    if (row && row.count > limit.max) wait = Math.max(wait, Math.min(row.left, limit.windowMs / 1000), 1);
  }
  return wait;
}

/** A right password clears the count for that person, and does not count against their network. */
export async function forgiveSignIn(limits: Limit[]): Promise<void> {
  const [pair, email, ip] = limits;
  await db.update(authAttempts).set({ count: 0 }).where(inArray(authAttempts.key, [pair!.key, email!.key]));
  if (ip) await db.update(authAttempts).set({ count: sql`greatest(${authAttempts.count} - 1, 0)` }).where(inArray(authAttempts.key, [ip.key]));
}

/** The sign-in service was down: nobody's fault, so nothing counts. */
export async function uncountAttempt(limits: Limit[]): Promise<void> {
  await db.update(authAttempts).set({ count: sql`greatest(${authAttempts.count} - 1, 0)` }).where(inArray(authAttempts.key, limits.map((limit) => limit.key)));
}
