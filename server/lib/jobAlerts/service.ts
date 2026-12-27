/**
 * Job alerts by email (PDR-0059). Anyone may ask for one, so an address only gets jobs after its owner
 * presses the link we send, and a stranger is told the same thing, in the same time, for every address.
 *
 * Configuration:
 *   JOB_ALERTS                 "off" closes new alerts and the morning run. Stopping an alert always works.
 *   JOB_ALERT_EMAILS_PER_DAY   default 25: up to 10 for people starting an alert, the rest for jobs,
 *                              so neither can use up the other's share. The free
 *                              email plan allows 100 a day, shared with applications (60) and sign-up emails.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, exists, gt, inArray, isNotNull, isNull, lt, lte, ne, or, sql, type SQL } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { jobAlertEmails, jobAlerts, jobs } from '../../../db/schema.js';
import { emailReady, postEmail } from '../applications/email.js';
import { publiclyVisible } from '../jobsQuery.js';
import { confirmMail, digestMail, type Criteria } from './mail.js';

const HOUR = 60 * 60_000;
const DAY = 24 * HOUR;
export const ALERTS_PER_ADDRESS = 3;
/** Strangers can start this many a day between them, so they can never use up the emails that carry jobs. */
const STARTS_PER_DAY = 10;
/** Unconfirmed alerts and their addresses are dropped after this. */
const CONFIRM_WITHIN = 7 * DAY;
const LIFETIME = 365 * DAY;
const CONFIRM_AGAIN_AFTER = 10 * 60_000;
/** First emails one address can be sent in this time, whatever was stopped or started since. */
const CONFIRMS_PER_ADDRESS = 4;
const CONFIRMS_WINDOW = 30 * DAY;
/**
 * Every answer to a stranger comes at this moment, whether or not an email was sent. The one try for a first
 * email is cut off before it, so a slow or busy email service cannot show that an address was new to us.
 */
const ANSWER_MS = 3000;
const FIRST_EMAIL_TIMEOUT_MS = 2500;
const SEND_TIMEOUT_MS = 8_000;
/** A digest still "sending" after this belongs to a run that was stopped. */
const STALE_MS = 10 * 60_000;
/** A first email also looks back a week, so it is not empty. */
const FIRST_LOOK_BACK = 7 * DAY;
const JOBS_PER_EMAIL = 10;
/** A little under the full period, because the morning run does not start at the same minute each day. */
const PERIOD = { daily: DAY - 4 * HOUR, weekly: 7 * DAY - 4 * HOUR, monthly: 30 * DAY - 4 * HOUR } as const;
export type Frequency = keyof typeof PERIOD;

export const alertsEnabled = () => emailReady() && process.env.JOB_ALERTS !== 'off';
export function alertEmailsPerDay(): number {
  const raw = process.env.JOB_ALERT_EMAILS_PER_DAY?.trim();
  const value = Number(raw);
  return raw && Number.isInteger(value) && value >= 0 ? value : 25;
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Alert = typeof jobAlerts.$inferSelect;
const refuse = (code: 'PRECONDITION_FAILED' | 'CONFLICT' | 'TOO_MANY_REQUESTS' | 'SERVICE_UNAVAILABLE', message: string) => new TRPCError({ code, message });
const lock = (tx: Tx) => tx.execute(sql`select pg_advisory_xact_lock(hashtext('job-alert-emails'))`);
const same = (column: typeof jobAlerts.category | typeof jobAlerts.employmentType | typeof jobAlerts.province, value: string | null) => (value === null ? isNull(column) : eq(column, value));
/** The same address always gives the same code, and without the server's secret nobody can test an address against it. */
const addressKeyOf = (email: string) => createHmac('sha256', process.env.JWT_SECRET ?? 'development').update(`job-alert:${email}`).digest('hex');
const newKeys = () => ({ token: randomBytes(32).toString('base64url'), stopToken: randomBytes(32).toString('base64url') });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Stopping erases the address. */
const stopped = (now: Date) => ({ stoppedAt: now, email: null });
const outlived = (now: Date) => or(lte(jobAlerts.expiresAt, now), and(isNull(jobAlerts.confirmedAt), lt(jobAlerts.createdAt, new Date(now.getTime() - CONFIRM_WITHIN))));

async function sentToday(tx: Tx, now: Date, extra?: SQL): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(jobAlertEmails).where(and(gt(jobAlertEmails.createdAt, new Date(now.getTime() - DAY)), ne(jobAlertEmails.status, 'failed'), extra));
  return row?.n ?? 0;
}
const settle = (id: string, status: 'sent' | 'failed' | 'unknown') => db.update(jobAlertEmails).set({ status }).where(eq(jobAlertEmails.id, id));

/** Alerts this address has switched on. */
async function liveCount(tx: Tx, email: string): Promise<number> {
  const [row] = await tx.select({ n: count() }).from(jobAlerts).where(and(eq(jobAlerts.email, email), isNull(jobAlerts.stoppedAt), isNotNull(jobAlerts.confirmedAt)));
  return row?.n ?? 0;
}
const started = (now: Date) => ({ confirmedAt: now, coveredUntil: new Date(now.getTime() - FIRST_LOOK_BACK), expiresAt: new Date(now.getTime() + LIFETIME) });

/** `ownEmail` is the address the signed-in person already proved is theirs; that alert starts at once. */
export async function createAlert(input: Criteria & { email: string; frequency: Frequency }, ownEmail: string | null): Promise<{ state: 'on' | 'check' }> {
  if (!alertsEnabled()) throw refuse('PRECONDITION_FAILED', 'ALERT_UNAVAILABLE');
  const email = input.email.trim().toLowerCase();
  const addressKey = addressKeyOf(email);
  const own = ownEmail !== null && ownEmail.trim().toLowerCase() === email;
  const now = new Date();

  const work = await db.transaction(async (tx) => {
    await lock(tx);
    await tx.update(jobAlerts).set(stopped(now)).where(and(eq(jobAlerts.email, email), isNull(jobAlerts.stoppedAt), outlived(now)));
    const [existing] = await tx.select().from(jobAlerts).where(and(
      eq(jobAlerts.email, email), isNull(jobAlerts.stoppedAt), same(jobAlerts.category, input.category), same(jobAlerts.employmentType, input.employmentType), same(jobAlerts.province, input.province),
    )).limit(1);

    if (own) {
      if (!existing?.confirmedAt && (await liveCount(tx, email)) >= ALERTS_PER_ADDRESS) throw refuse('CONFLICT', 'ALERT_TOO_MANY');
      if (existing) await tx.update(jobAlerts).set({ frequency: input.frequency, ...(existing.confirmedAt ? {} : started(now)) }).where(eq(jobAlerts.id, existing.id));
      else await tx.insert(jobAlerts).values({ email, addressKey, ...newKeys(), category: input.category, employmentType: input.employmentType, province: input.province, frequency: input.frequency, ...started(now) });
      return { state: 'on' as const };
    }

    // The day's room is checked before anything about this address, so a full day reads the same for all of them.
    if ((await sentToday(tx, now, eq(jobAlertEmails.kind, 'confirm'))) >= Math.min(STARTS_PER_DAY, alertEmailsPerDay())) throw refuse('TOO_MANY_REQUESTS', 'ALERT_BUSY');
    const [refused] = await tx.select({ id: jobAlerts.id }).from(jobAlerts).where(and(eq(jobAlerts.addressKey, addressKey), isNotNull(jobAlerts.refusedAt))).limit(1);
    const [{ asked = 0, latest = null } = {}] = await tx
      .select({ asked: count(), latest: sql<Date | string | null>`max(${jobAlertEmails.createdAt}) filter (where ${jobAlertEmails.alertId} = ${existing?.id ?? null}::uuid)` })
      .from(jobAlertEmails).innerJoin(jobAlerts, eq(jobAlerts.id, jobAlertEmails.alertId))
      .where(and(eq(jobAlerts.addressKey, addressKey), eq(jobAlertEmails.kind, 'confirm'), ne(jobAlertEmails.status, 'failed'), gt(jobAlertEmails.createdAt, new Date(now.getTime() - CONFIRMS_WINDOW))));
    const quiet = Boolean(refused) || Boolean(existing?.confirmedAt) || asked >= CONFIRMS_PER_ADDRESS || (latest !== null && now.getTime() - new Date(latest).getTime() < CONFIRM_AGAIN_AFTER) || (await liveCount(tx, email)) >= ALERTS_PER_ADDRESS;
    if (quiet) return { state: 'check' as const };

    const [alert] = existing
      ? await tx.update(jobAlerts).set({ frequency: input.frequency }).where(eq(jobAlerts.id, existing.id)).returning()
      : await tx.insert(jobAlerts).values({ email, addressKey, ...newKeys(), category: input.category, employmentType: input.employmentType, province: input.province, frequency: input.frequency, expiresAt: new Date(now.getTime() + LIFETIME) }).returning();
    const [mail] = await tx.insert(jobAlertEmails).values({ alertId: alert!.id, kind: 'confirm' }).returning({ id: jobAlertEmails.id });
    return { state: 'check' as const, send: { alert: alert!, mailId: mail!.id } };
  });

  if ('send' in work && work.send) {
    const { alert, mailId } = work.send;
    const outcome = await postEmail(confirmMail(email, alert.token, alert), `job-alert/${mailId}`, FIRST_EMAIL_TIMEOUT_MS, 1);
    await settle(mailId, outcome.status);
    console.log(JSON.stringify({ msg: 'job_alert.confirm', id: alert.id, status: outcome.status, reason: 'reason' in outcome ? outcome.reason : null }));
    // A refusal is not passed on: it would say that this address was new to us.
  }
  if (work.state === 'check') await wait(Math.max(0, ANSWER_MS - (Date.now() - now.getTime())));
  return { state: work.state };
}

const byToken = async (token: string): Promise<Alert | undefined> => (await db.select().from(jobAlerts).where(eq(jobAlerts.token, token)).limit(1))[0];
/** Enough for the owner to recognise it, not enough to read it off a shared screen. */
const hint = (email: string) => { const [name = '', host = ''] = email.split('@'); return `${name.slice(0, 1)}•••@${host}`; };

export async function openAlert(token: string) {
  const alert = await byToken(token);
  if (!alert) return { state: 'gone' as const };
  if (alert.stoppedAt || !alert.email) return { state: 'stopped' as const };
  const now = new Date();
  const [old] = await db.select({ id: jobAlerts.id }).from(jobAlerts).where(and(eq(jobAlerts.id, alert.id), outlived(now))).limit(1);
  if (old) return { state: 'gone' as const };
  return { state: alert.confirmedAt ? 'on' as const : 'waiting' as const, category: alert.category, employmentType: alert.employmentType, province: alert.province, frequency: alert.frequency, email: hint(alert.email), endsAt: alert.expiresAt };
}

export async function startAlert(token: string) {
  const now = new Date();
  await db.transaction(async (tx) => {
    await lock(tx);
    const [alert] = await tx.select().from(jobAlerts).where(and(eq(jobAlerts.token, token), isNull(jobAlerts.stoppedAt), isNull(jobAlerts.confirmedAt), gt(jobAlerts.createdAt, new Date(now.getTime() - CONFIRM_WITHIN)))).limit(1);
    if (!alert?.email) return;
    if ((await liveCount(tx, alert.email)) >= ALERTS_PER_ADDRESS) throw refuse('CONFLICT', 'ALERT_TOO_MANY');
    await tx.update(jobAlerts).set(started(now)).where(eq(jobAlerts.id, alert.id));
  });
  return openAlert(token);
}

export async function setAlertFrequency(token: string, frequency: Frequency) {
  await db.update(jobAlerts).set({ frequency }).where(and(eq(jobAlerts.token, token), isNull(jobAlerts.stoppedAt)));
  return openAlert(token);
}

export async function stopAlert(token: string) {
  await db.update(jobAlerts).set(stopped(new Date())).where(and(eq(jobAlerts.token, token), isNull(jobAlerts.stoppedAt)));
  return openAlert(token);
}

/** "This was not me": nobody but the owner, signed in, can have this address emailed from the form again. */
export async function refuseAlert(token: string) {
  const now = new Date();
  await db.update(jobAlerts).set({ ...stopped(now), refusedAt: now }).where(and(eq(jobAlerts.token, token), isNull(jobAlerts.stoppedAt), isNull(jobAlerts.confirmedAt)));
  return openAlert(token);
}

/** The key in the unsubscribe address of an email. It stops the alert and shows nothing about it. */
export async function stopByKey(stopToken: string) {
  await db.update(jobAlerts).set(stopped(new Date())).where(and(eq(jobAlerts.stopToken, stopToken), isNull(jobAlerts.stoppedAt)));
  return { state: 'stopped' as const };
}

/** Open jobs published since this alert was last covered. Works beside one alert, or inside a query over all of them. */
const fits = (now: Date) => and(
  publiclyVisible(now),
  gt(jobs.publishedAt, jobAlerts.coveredUntil),
  // One published while the run is going waits for the next email instead of appearing in both.
  lte(jobs.publishedAt, now),
  or(isNull(jobAlerts.category), eq(jobs.category, jobAlerts.category)),
  or(isNull(jobAlerts.employmentType), sql`${jobs.employmentType}::text = ${jobAlerts.employmentType}`),
  or(isNull(jobAlerts.province), eq(jobs.province, jobAlerts.province)),
);

/**
 * Puts an alert back to where it stood before an email that may not have arrived, so its jobs are not lost.
 * After an uncertain send that can mean the same jobs twice, once; a second uncertain send in a row is let go.
 */
async function putBack(mailId: string, certain: boolean): Promise<void> {
  await db.transaction(async (tx) => {
    await lock(tx);
    const [mail] = await tx.select().from(jobAlertEmails).where(eq(jobAlertEmails.id, mailId)).limit(1);
    if (!mail?.coveredBefore) return;
    if (!certain) {
      const [before] = await tx.select({ status: jobAlertEmails.status }).from(jobAlertEmails)
        .where(and(eq(jobAlertEmails.alertId, mail.alertId), eq(jobAlertEmails.kind, 'digest'), lt(jobAlertEmails.createdAt, mail.createdAt))).orderBy(desc(jobAlertEmails.createdAt)).limit(1);
      if (before?.status === 'unknown') return;
    }
    await tx.update(jobAlerts).set({ lastEmailedAt: mail.emailedBefore, coveredUntil: mail.coveredBefore }).where(and(eq(jobAlerts.id, mail.alertId), eq(jobAlerts.lastEmailedAt, mail.createdAt)));
  });
}

export interface AlertRun { off?: true; dropped: number; sent: number; failed: number; unknown: number; stoppedBy: 'done' | 'day_limit' | 'time' | 'provider' }

/** The morning run: drops what has ended, then sends each due alert its new jobs. No new jobs, no email. */
export async function runJobAlerts(now = new Date(), budgetMs = 30_000): Promise<AlertRun> {
  const result: AlertRun = { dropped: 0, sent: 0, failed: 0, unknown: 0, stoppedBy: 'done' };
  // Addresses that have run out are erased even while sending is off.
  result.dropped = (await db.update(jobAlerts).set(stopped(now)).where(and(isNull(jobAlerts.stoppedAt), outlived(now))).returning({ id: jobAlerts.id })).length;
  if (!alertsEnabled()) return { ...result, off: true };
  // A run that was stopped half way never learnt what became of its last email.
  const left = await db.update(jobAlertEmails).set({ status: 'unknown' }).where(and(eq(jobAlertEmails.kind, 'digest'), eq(jobAlertEmails.status, 'sending'), lt(jobAlertEmails.createdAt, new Date(now.getTime() - STALE_MS)))).returning({ id: jobAlertEmails.id });
  for (const mail of left) await putBack(mail.id, false);
  // The last email may start just before this and take two tries, all inside the 60 seconds a function has.
  const until = Date.now() + budgetMs;
  const limit = Math.max(0, alertEmailsPerDay() - STARTS_PER_DAY);
  const tried: string[] = [];
  let silent = 0;

  for (;;) {
    if (Date.now() > until) { result.stoppedBy = 'time'; return result; }
    // Claimed before it is sent, one at a time across servers, so nobody gets the same jobs twice.
    const claim = await db.transaction(async (tx) => {
      await lock(tx);
      const due = or(isNull(jobAlerts.lastEmailedAt), ...(Object.keys(PERIOD) as Frequency[]).map((name) => and(eq(jobAlerts.frequency, name), lte(jobAlerts.lastEmailedAt, new Date(now.getTime() - PERIOD[name])))));
      const [alert] = await tx.select().from(jobAlerts)
        .where(and(isNull(jobAlerts.stoppedAt), isNotNull(jobAlerts.confirmedAt), due, tried.length > 0 ? sql`not ${inArray(jobAlerts.id, tried)}` : undefined, exists(tx.select({ one: sql`1` }).from(jobs).where(fits(now)))))
        .orderBy(sql`${jobAlerts.lastEmailedAt} asc nulls first`, asc(jobAlerts.confirmedAt)).limit(1);
      if (!alert?.email) return 'none' as const;
      if ((await sentToday(tx, now, eq(jobAlertEmails.kind, 'digest'))) >= limit) return 'full' as const;
      const where = and(eq(jobAlerts.id, alert.id), fits(now));
      const list = await tx.select({ id: jobs.id, title: jobs.title, employerName: jobs.employerName, city: jobs.city, province: jobs.province, closesAt: jobs.closesAt })
        .from(jobs).innerJoin(jobAlerts, sql`true`).where(where).orderBy(desc(jobs.publishedAt), asc(jobs.id)).limit(JOBS_PER_EMAIL);
      const [all] = await tx.select({ n: count() }).from(jobs).innerJoin(jobAlerts, sql`true`).where(where);
      await tx.update(jobAlerts).set({ lastEmailedAt: now, coveredUntil: now }).where(eq(jobAlerts.id, alert.id));
      const [mail] = await tx.insert(jobAlertEmails).values({ alertId: alert.id, kind: 'digest', createdAt: now, coveredBefore: alert.coveredUntil, emailedBefore: alert.lastEmailedAt }).returning({ id: jobAlertEmails.id });
      return { alert, email: alert.email, list, total: all?.n ?? list.length, mailId: mail!.id };
    });
    if (claim === 'none') return result;
    if (claim === 'full') { result.stoppedBy = 'day_limit'; return result; }

    tried.push(claim.alert.id);
    const send = () => postEmail(digestMail(claim.email, claim.alert.token, claim.alert, claim.list, claim.total), `job-alert/${claim.mailId}`, SEND_TIMEOUT_MS);
    let outcome = await send();
    // The same request again is safe: the email service sends it once.
    if (outcome.status === 'unknown') { await wait(1000); outcome = await send(); if (outcome.status === 'failed') outcome = { status: 'unknown', reason: outcome.reason }; }
    await settle(claim.mailId, outcome.status);
    result[outcome.status] += 1;
    if (outcome.status === 'sent') { silent = 0; continue; }
    await putBack(claim.mailId, outcome.status === 'failed');
    console.error(JSON.stringify({ msg: 'job_alert.digest_not_sent', id: claim.alert.id, status: outcome.status, reason: outcome.reason }));
    silent = outcome.status === 'unknown' ? silent + 1 : 0;
    // The service is down or full: leave the rest for the next run instead of using up everyone's turn.
    if (silent >= 2 || (outcome.status === 'failed' && (outcome.busy || /quota/i.test(outcome.reason)))) { result.stoppedBy = 'provider'; return result; }
  }
}
