// PDR-0052: applications Levav emails to employers when the member presses send.
import { and, desc, eq, gt, inArray, ne, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { applicationEmails, jobs } from '../../db/schema.js';
import { isVettedTalent } from '../lib/access.js';
import { SENDS_PER_DAY, requireSender, sendApplication, sendTestEmail, sendable, shownStatus, tooOldToRepeat } from '../lib/applications/service.js';
import { emailReady, sendingEnabled } from '../lib/applications/email.js';
import { publiclyVisible } from '../lib/jobsQuery.js';
import { adminProcedure, authedProcedure, router } from '../trpc.js';

/** No control characters: they could split an email header. */
const subject = z.string().trim().min(5).max(200).regex(/^[^\u0000-\u001f\u007f\u2028\u2029]*$/, 'INVALID_SUBJECT');

/** Line breaks and tabs are fine in a letter; other control characters are not text. */
const letter = z.string().trim().min(80).max(4000).transform((text) => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, ''));

export const applicationsRouter = router({
  /** Whether this member can send through Levav today, and how many are left. */
  status: authedProcedure.query(async ({ ctx }) => {
    if (!sendingEnabled()) return { available: false as const, checked: false, left: 0 };
    const [checked, recent] = await Promise.all([
      isVettedTalent(ctx.user.userId),
      db.select({ id: applicationEmails.id }).from(applicationEmails)
        .where(and(eq(applicationEmails.userId, ctx.user.userId), ne(applicationEmails.status, 'failed'), gt(applicationEmails.attemptedAt, new Date(Date.now() - 24 * 60 * 60_000)))),
    ]);
    return { available: true as const, checked, left: Math.max(0, SENDS_PER_DAY - recent.length) };
  }),

  /** What each chosen job needs before it can go. Employers' addresses are only for members who may send (PDR-0037). */
  review: authedProcedure
    .input(z.object({ jobIds: z.array(z.string().uuid()).min(1).max(15) }).strict())
    .query(async ({ ctx, input }) => {
      await requireSender(ctx.user.userId);
      const sent = await db.select({ jobId: applicationEmails.jobId, status: applicationEmails.status, attemptedAt: applicationEmails.attemptedAt, subject: applicationEmails.subject, letter: applicationEmails.letter })
        .from(applicationEmails).where(and(eq(applicationEmails.userId, ctx.user.userId), inArray(applicationEmails.jobId, input.jobIds)));
      // An uncertain send can still be settled after its job has closed.
      const uncertain = sent.filter((row) => row.jobId && shownStatus(row) === 'unknown').map((row) => row.jobId!);
      const open = await db.select({ id: jobs.id, title: jobs.title, employerName: jobs.employerName, skills: jobs.skills, closesAt: jobs.closesAt, applyMethod: jobs.applyMethod, applyEmail: jobs.applyEmail, description: jobs.description, requirements: jobs.requirements })
        .from(jobs).where(and(inArray(jobs.id, input.jobIds), or(publiclyVisible(new Date()), uncertain.length > 0 ? inArray(jobs.id, uncertain) : undefined)));
      return open
        .map(({ description, requirements, applyMethod, ...job }) => {
          const earlier = sent.find((row) => row.jobId === job.id);
          const status = earlier ? shownStatus(earlier) : null;
          return {
            ...job, status,
            // An uncertain one can only be repeated as it was, so the member is shown exactly that letter.
            repeats: earlier && status === 'unknown' ? { subject: earlier.subject, letter: earlier.letter } : null,
            oneTap: earlier && status === 'unknown' ? (tooOldToRepeat(earlier) ? 'too_late' as const : 'yes' as const) : sendable({ ...job, applyMethod, description, requirements }),
          };
        })
        .sort((a, b) => input.jobIds.indexOf(a.id) - input.jobIds.indexOf(b.id));
    }),

  send: authedProcedure
    .input(z.object({ jobId: z.string().uuid(), subject, letter })
      .strict())
    .mutation(({ ctx, input }) => sendApplication(ctx.user.userId, input)),

  /** For the admin desk: is the key there, and is sending open to members? */
  adminStatus: adminProcedure.query(() => ({ ready: emailReady(), open: sendingEnabled() })),
  adminTest: adminProcedure.mutation(({ ctx }) => sendTestEmail(ctx.user.userId)),

  /** The member's own record of what was sent. */
  list: authedProcedure.query(async ({ ctx }) => {
    const rows = await db.select({ jobId: applicationEmails.jobId, jobTitle: applicationEmails.jobTitle, employerName: applicationEmails.employerName, toEmail: applicationEmails.toEmail, subject: applicationEmails.subject, letter: applicationEmails.letter, status: applicationEmails.status, attemptedAt: applicationEmails.attemptedAt, sentAt: applicationEmails.sentAt })
      .from(applicationEmails).where(eq(applicationEmails.userId, ctx.user.userId)).orderBy(desc(applicationEmails.attemptedAt)).limit(200);
    return rows.map((row) => ({ ...row, status: shownStatus(row) }));
  }),
});
