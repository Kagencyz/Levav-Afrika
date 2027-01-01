/** One-tap sending (PDR-0052): who may send, to which jobs, how often, and never the same application twice. */
import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, count, eq, gt, inArray, ne, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { applicationEmails, jobTracker, jobs } from '../../../db/schema.js';
import { requireAdult } from '../ageGate.js';
import { isVettedTalent } from '../access.js';
import { publiclyVisible } from '../jobsQuery.js';
import { cvFor, cvSchema, type CvDetails } from '../cv/cvData.js';
import { cvFileName, cvPdf, letterFileName, letterPdf } from '../cv/pdf.js';
import { word } from '../cv/words.js';
import { asksForMore, defaultSubject, emailReady, emailsPerDay, employerStopped, oneLine, sendApplicationEmail, sendingEnabled } from './email.js';

/** Enough for a serious day of applying, few enough that each letter is read. */
export const SENDS_PER_DAY = 15;
/** A job that keeps being refused is not worth more tries, and each one reaches the provider. */
const TRIES_PER_JOB = 5;
const DAY_MS = 24 * 60 * 60_000;
/** An attempt with no answer after this is no longer running. */
const STALE_MS = 2 * 60_000;
/** Resend remembers a request for 24 hours. Inside that time a repeat cannot send twice. */
const REPEATABLE_MS = 23 * 60 * 60_000;
/** The same role at the same employer inside this time is the same advert, listed twice. */
const SAME_ADVERT_DAYS = 30;

type Row = typeof applicationEmails.$inferSelect;
const refuse = (code: 'PRECONDITION_FAILED' | 'FORBIDDEN' | 'CONFLICT' | 'TOO_MANY_REQUESTS' | 'BAD_REQUEST' | 'SERVICE_UNAVAILABLE' | 'NOT_FOUND', message: string) => new TRPCError({ code, message });

/** The state a member sees. A send that stopped half way is "unknown", not "sending". */
export const shownStatus = (row: Pick<Row, 'status' | 'attemptedAt'>, now = Date.now()): Row['status'] =>
  (row.status === 'sending' && now - row.attemptedAt.getTime() > STALE_MS ? 'unknown' : row.status);

/** Can this job go by one tap, and if not, why not? */
export function sendable(job: { applyMethod: string; applyEmail: string | null; description: string; requirements: string | null }): 'yes' | 'not_email' | 'asks_for_more' | 'stopped' {
  if (job.applyMethod !== 'email' || !job.applyEmail) return 'not_email';
  if (employerStopped(job.applyEmail)) return 'stopped';
  return asksForMore(job.description, job.requirements) ? 'asks_for_more' : 'yes';
}

/** Sending through Levav is for members who are 18 and whose profile Levav has checked. */
export async function requireSender(userId: string): Promise<void> {
  if (!sendingEnabled()) throw refuse('PRECONDITION_FAILED', 'SEND_UNAVAILABLE');
  await requireAdult(userId);
  // The email carries Levav's name, so it is only for people Levav has checked.
  if (!(await isVettedTalent(userId))) throw refuse('FORBIDDEN', 'VETTING_REQUIRED');
}

/** Past the time when the same request can safely be repeated. */
export const tooOldToRepeat = (row: Pick<Row, 'attemptedAt'>, now = Date.now()) => now - row.attemptedAt.getTime() > REPEATABLE_MS;

type Reserved = { row: Row; repeat: boolean };

interface Target { id: string; title: string; employerName: string; applyEmail: string }

async function reserve(userId: string, jobId: string, job: Target | null, content: { subject: string; letter: string }, cv: CvDetails): Promise<Reserved> {
  return db.transaction(async (tx) => {
    // One at a time across all servers, so two taps cannot both pass the checks and the day's limits hold.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('application-emails'))`);
    const now = new Date();
    const [existing] = await tx.select().from(applicationEmails).where(and(eq(applicationEmails.userId, userId), eq(applicationEmails.jobId, jobId))).limit(1);
    const [tracked] = await tx.select({ stage: jobTracker.stage }).from(jobTracker).where(and(eq(jobTracker.userId, userId), eq(jobTracker.jobId, jobId))).limit(1);
    const state = existing ? shownStatus(existing, now.getTime()) : null;
    if (state === 'sent') throw refuse('CONFLICT', 'SEND_ALREADY_SENT');
    if (state === 'sending') throw refuse('CONFLICT', 'SEND_IN_PROGRESS');
    if (existing && state === 'unknown') {
      if (tooOldToRepeat(existing, now.getTime())) throw refuse('CONFLICT', 'SEND_UNCERTAIN');
      // The first try may never have arrived, so an employer who has since said stop must not get this one.
      if (employerStopped(existing.toEmail)) throw refuse('BAD_REQUEST', 'SEND_NOT_FOR_THIS_JOB');
      if (tracked && tracked.stage !== 'saved') throw refuse('CONFLICT', 'SEND_ALREADY_APPLIED');
      // Repeats exactly what was tried before, whatever the box says now. The time stays that of the first try.
      return { row: existing, repeat: true };
    }
    if (!job) throw refuse('NOT_FOUND', 'This job is no longer open.');
    if (existing && existing.attempt >= TRIES_PER_JOB && !/quota/i.test(existing.failure ?? '')) throw refuse('CONFLICT', 'SEND_TOO_MANY_TRIES');
    if (tracked && tracked.stage !== 'saved') throw refuse('CONFLICT', 'SEND_ALREADY_APPLIED');

    // The same advert can be listed twice. The employer still gets one application for it.
    const [twin] = await tx.select({ id: applicationEmails.id }).from(applicationEmails).where(and(
      eq(applicationEmails.userId, userId), inArray(applicationEmails.status, ['sent', 'sending', 'unknown']),
      sql`lower(${applicationEmails.toEmail}) = lower(${job.applyEmail})`, sql`lower(trim(${applicationEmails.jobTitle})) = lower(trim(${job.title}))`,
      sql`lower(trim(${applicationEmails.employerName})) = lower(trim(${job.employerName}))`,
      gt(applicationEmails.attemptedAt, new Date(now.getTime() - SAME_ADVERT_DAYS * DAY_MS)),
    )).limit(1);
    if (twin) throw refuse('CONFLICT', 'SEND_SAME_ADVERT');

    const recent = and(gt(applicationEmails.attemptedAt, new Date(now.getTime() - DAY_MS)), ne(applicationEmails.status, 'failed'));
    const [mine] = await tx.select({ n: count() }).from(applicationEmails).where(and(recent, eq(applicationEmails.userId, userId)));
    if ((mine?.n ?? 0) >= SENDS_PER_DAY) throw refuse('TOO_MANY_REQUESTS', 'SEND_DAY_LIMIT');
    const [everyone] = await tx.select({ n: count() }).from(applicationEmails).where(recent);
    if ((everyone?.n ?? 0) >= emailsPerDay()) throw refuse('TOO_MANY_REQUESTS', 'SEND_BUSY');

    const values = { jobTitle: job.title, employerName: job.employerName, toEmail: job.applyEmail, replyTo: cv.email, subject: content.subject, letter: content.letter, cv, status: 'sending' as const, attemptedAt: now, failure: null };
    const [row] = existing
      ? await tx.update(applicationEmails).set({ ...values, attempt: existing.attempt + 1 }).where(eq(applicationEmails.id, existing.id)).returning()
      : await tx.insert(applicationEmails).values({ userId, jobId: job.id, ...values }).returning();
    return { row: row!, repeat: false };
  });
}

export async function sendApplication(userId: string, input: { jobId: string; subject: string; letter: string }): Promise<{ status: 'sent' }> {
  await requireSender(userId);
  const [[job], [earlier]] = await Promise.all([
    db.select({ id: jobs.id, title: jobs.title, employerName: jobs.employerName, applyMethod: jobs.applyMethod, applyEmail: jobs.applyEmail, description: jobs.description, requirements: jobs.requirements })
      .from(jobs).where(and(eq(jobs.id, input.jobId), publiclyVisible(new Date()))).limit(1),
    db.select({ status: applicationEmails.status, attemptedAt: applicationEmails.attemptedAt }).from(applicationEmails)
      .where(and(eq(applicationEmails.userId, userId), eq(applicationEmails.jobId, input.jobId))).limit(1),
  ]);
  // An uncertain send can still be settled after the job has closed or its advert has changed.
  const settling = Boolean(earlier && shownStatus(earlier) === 'unknown');
  if (!settling) {
    if (!job) throw refuse('NOT_FOUND', 'This job is no longer open.');
    if (sendable(job) !== 'yes') throw refuse('BAD_REQUEST', 'SEND_NOT_FOR_THIS_JOB');
  }
  const cv = await cvFor(userId);
  if (!cv) throw refuse('FORBIDDEN', 'VETTING_REQUIRED');

  const target = job && sendable(job) === 'yes' ? { id: job.id, title: job.title, employerName: job.employerName, applyEmail: job.applyEmail! } : null;
  const { row, repeat } = await reserve(userId, input.jobId, target, { subject: oneLine(input.subject).slice(0, 200), letter: input.letter }, cv);
  const sentCv = cvSchema.parse(row.cv);
  let outcome: Awaited<ReturnType<typeof sendApplicationEmail>>;
  try {
    const [pdf, letter] = await Promise.all([cvPdf(sentCv, row.attemptedAt), letterPdf(row.letter, sentCv, row.attemptedAt)]);
    outcome = await sendApplicationEmail({ id: row.id, attempt: row.attempt, name: sentCv.name, replyTo: row.replyTo, to: row.toEmail, subject: row.subject, letter: row.letter, files: [{ fileName: cvFileName(sentCv.name), pdf }, { fileName: letterFileName(sentCv.name), pdf: letter }] });
  } catch (error) {
    // Nothing left Levav: the CV could not be drawn. After a repeat the first try may still have arrived.
    console.error(JSON.stringify({ msg: 'application.email.build_failed', id: row.id, error: error instanceof Error ? error.message : 'unknown' }));
    outcome = repeat ? { status: 'unknown', reason: 'build_failed' } : { status: 'failed', reason: 'build_failed', busy: false };
  }
  // A refusal of a repeat says nothing about whether the first try arrived.
  if (repeat && outcome.status === 'failed') outcome = { status: 'unknown', reason: outcome.reason };
  console.log(JSON.stringify({ msg: 'application.email', id: row.id, attempt: row.attempt, repeat, status: outcome.status, reason: 'reason' in outcome ? outcome.reason : null }));

  await db.transaction(async (tx) => {
    const now = new Date();
    await tx.update(applicationEmails).set(outcome.status === 'sent'
      ? { status: 'sent', sentAt: now, failure: null, ...(outcome.providerId ? { providerId: outcome.providerId } : {}) }
      : { status: outcome.status, failure: outcome.reason.slice(0, 120) })
      .where(and(eq(applicationEmails.id, row.id), eq(applicationEmails.attempt, row.attempt), ne(applicationEmails.status, 'sent')));
    if (outcome.status === 'unknown') {
      // Kept under My jobs, where the member sees that we could not confirm it.
      await tx.insert(jobTracker).values({ userId, jobId: input.jobId, stage: 'saved' }).onConflictDoUpdate({ target: [jobTracker.userId, jobTracker.jobId], set: { archivedAt: null, updatedAt: now } });
    }
    if (outcome.status !== 'sent') return;
    await tx.insert(jobTracker).values({ userId, jobId: input.jobId, stage: 'applied' }).onConflictDoUpdate({
      target: [jobTracker.userId, jobTracker.jobId],
      set: { stage: 'applied', archivedAt: null, updatedAt: now },
      setWhere: eq(jobTracker.stage, 'saved'),
    });
  });
  if (outcome.status === 'sent') return { status: 'sent' };
  if (outcome.status === 'unknown') throw refuse('SERVICE_UNAVAILABLE', 'SEND_NO_ANSWER');
  throw outcome.busy ? refuse('TOO_MANY_REQUESTS', 'SEND_BUSY') : refuse('SERVICE_UNAVAILABLE', 'SEND_FAILED');
}

/** An admin's own CV and a sample letter, sent to the admin's own address only. It proves the key, the address and the attachment. */
export async function sendTestEmail(userId: string): Promise<{ to: string }> {
  if (!emailReady()) throw refuse('PRECONDITION_FAILED', 'SEND_UNAVAILABLE');
  const cv = await cvFor(userId);
  if (!cv) throw refuse('PRECONDITION_FAILED', 'PROFILE_REQUIRED');
  const letter = `${word('send.test.first')}\n\n${word('send.test.second')}\n\n${cv.name}`;
  const now = new Date();
  const outcome = await sendApplicationEmail({
    id: `test-${randomUUID()}`, attempt: 1, name: cv.name, replyTo: cv.email, to: cv.email,
    subject: defaultSubject(word('send.test.role'), cv.name), letter, files: [{ fileName: cvFileName(cv.name), pdf: await cvPdf(cv, now) }, { fileName: letterFileName(cv.name), pdf: await letterPdf(letter, cv, now) }],
  });
  console.log(JSON.stringify({ msg: 'application.email.test', status: outcome.status, reason: 'reason' in outcome ? outcome.reason : null }));
  if (outcome.status !== 'sent') throw refuse('SERVICE_UNAVAILABLE', outcome.status === 'unknown' ? 'SEND_NO_ANSWER' : 'SEND_FAILED');
  return { to: cv.email };
}
