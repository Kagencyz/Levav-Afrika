// PDR-0046: polishing a cover letter with AI. Nothing is stored or sent: the member gets the wording
// back, reads it and decides.
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { jobs, talents, users } from '../../db/schema.js';
import { requireAdult } from '../lib/ageGate.js';
import { AiInvalidOutputError, chatJson, letterAiConfig } from '../lib/ai/kimi.js';
import { AiLimitError, isAiFailure, withAiGuard } from '../lib/ai/guard.js';
import { employerForbidsAi, hideIdentity, polishMessages, polishSchemaFor, withoutNames, type Identity } from '../lib/ai/polishLetter.js';
import { groundedConcerns, letterCheckSchema, prepareLetterCheck, soundQuestions } from '../lib/ai/concerns.js';
import { cvLines } from '../lib/ai/improveCv.js';
import { cvText } from './cv.js';
import { publiclyVisible } from '../lib/jobsQuery.js';
import { authedProcedure, router } from '../trpc.js';

/** Enough for a full sitting of applications with second tries; the cap stops abuse and cost. */
export const POLISHES_PER_DAY = 15;

const letter = z.string().trim().min(80).max(4000);
const line = z.string().trim().min(2).max(200).regex(/^[^\u0000-\u001f\u007f]*$/);

// A job on Levav, or one the member found elsewhere and typed in.
const letterForJob = z.union([
  z.object({ jobId: z.string().uuid(), letter }).strict(),
  z.object({ typed: z.object({ role: line, employer: line }).strict(), letter }).strict(),
]);

/** A typed-in job is the member's own text, so their name or contacts could be in it. */
const hiddenJob = <T extends { role: string; employer: string }>(job: T, identity: Identity): T => {
  const hide = (value: string) => hideIdentity(withoutNames(value, identity.names), identity).text.replace(/\[[A-Z]+\d+\]/g, '(removed)');
  return { ...job, role: hide(job.role), employer: hide(job.employer) };
};

async function openJob(id: string) {
  const [job] = await db
    .select({ role: jobs.title, employer: jobs.employerName, summary: jobs.description, requirements: jobs.requirements })
    .from(jobs).where(and(eq(jobs.id, id), publiclyVisible(new Date()))).limit(1);
  if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'This job is no longer open.' });
  if (employerForbidsAi(`${job.summary}\n${job.requirements ?? ''}`)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'LETTER_AI_FORBIDDEN' });
  return job;
}

export const lettersRouter = router({
  polishStatus: authedProcedure.query(() => ({ available: letterAiConfig().enabled })),

  polish: authedProcedure
    .input(letterForJob)
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      if (!letterAiConfig().enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const job = 'jobId' in input ? await openJob(input.jobId) : { ...input.typed, summary: '' };
      const [person] = await db.select({ account: users.name, email: users.email, name: talents.name, phone: talents.phone })
        .from(users).leftJoin(talents, eq(talents.userId, users.id)).where(eq(users.id, userId)).limit(1);
      if (!person) throw new TRPCError({ code: 'UNAUTHORIZED' });

      const identity = { names: [person.name, person.account], phone: person.phone, email: person.email };
      const { text, restore } = hideIdentity(input.letter, identity);
      // A typed-in job is the member's own text, so their name could be in it.
      const shown = 'typed' in input ? hiddenJob(job, identity) : job;
      try {
        const { data } = await withAiGuard({ userId, feature: 'cover_letter', config: letterAiConfig(), perDay: POLISHES_PER_DAY }, (options) =>
          chatJson(polishSchemaFor(text, [job.role, job.employer]), polishMessages(text, shown), { ...options, temperature: 0.4, reasoningEffort: 'low', maxTokens: 6000 }));
        return { letter: restore(data.letter).slice(0, 4000) };
      } catch (error) {
        if (error instanceof AiLimitError && error.limit === 'day') throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'LETTER_LIMIT' });
        if (error instanceof AiInvalidOutputError) throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'LETTER_NOT_FAITHFUL' });
        if (error instanceof AiLimitError || isAiFailure(error)) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'LETTER_FAILED' });
        throw error;
      }
    }),

  /** Reads the letter beside the member's own CV and the job, and says what an employer would doubt. Changes nothing, stores nothing. */
  check: authedProcedure
    .input(letterForJob)
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const config = letterAiConfig();
      if (!config.enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const job = 'jobId' in input ? await openJob(input.jobId) : { ...input.typed, summary: '', requirements: null };
      const [row] = await db.select({ account: users.name, email: users.email, talent: talents }).from(talents).innerJoin(users, eq(users.id, talents.userId)).where(eq(talents.userId, userId)).limit(1);
      if (!row) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_REQUIRED' });
      const { cv } = await cvText(row.talent);
      const identity = { names: [row.talent.name, row.account], phone: row.talent.phone, email: row.email };
      const shown = 'typed' in input ? hiddenJob(job, identity) : job;
      const { messages, restore, known } = prepareLetterCheck(input.letter, cvLines(cv).join('\n'), shown, identity);
      try {
        const { data } = await withAiGuard({ userId, feature: 'cover_letter', config, perDay: POLISHES_PER_DAY }, (options) =>
          chatJson(letterCheckSchema, messages, { ...options, temperature: 0.2, reasoningEffort: 'low', maxTokens: 4000 }));
        return { concerns: groundedConcerns(data.concerns, input.letter, known, restore), questions: soundQuestions(data.questions, known, restore, 3) };
      } catch (error) {
        if (error instanceof AiLimitError && error.limit === 'day') throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'LETTER_LIMIT' });
        if (error instanceof AiLimitError || error instanceof AiInvalidOutputError || isAiFailure(error)) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'CHECK_FAILED' });
        throw error;
      }
    }),
});
