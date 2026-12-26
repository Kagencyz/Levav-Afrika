// PDR-0046: polishing a cover letter with AI. Nothing is stored or sent: the member gets the wording
// back, reads it and decides.
import { TRPCError } from '@trpc/server';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { aiUsage, jobs, talents, users } from '../../db/schema.js';
import { requireAdult } from '../lib/ageGate.js';
import { AiInvalidOutputError, AiProviderError, AiUnavailableError, aiConfig, chatJson, estimateCostUsd, ratesFor, type Usage } from '../lib/ai/kimi.js';
import { employerForbidsAi, hideIdentity, inventedDetails, lostTokens, polishMessages, polishSchema } from '../lib/ai/polishLetter.js';
import { publiclyVisible } from '../lib/jobsQuery.js';
import { authedProcedure, router } from '../trpc.js';

/** Enough for a full sitting of applications with second tries; the cap stops abuse and cost. */
export const POLISHES_PER_DAY = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

const reserve = (userId: string) => db.transaction(async (tx) => {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`cover_letter:${userId}`}))`);
  const [row] = await tx.select({ total: count() }).from(aiUsage).where(and(
    eq(aiUsage.userId, userId), eq(aiUsage.feature, 'cover_letter'), eq(aiUsage.outcome, 'started'), gte(aiUsage.createdAt, new Date(Date.now() - DAY_MS)),
  ));
  if (Number(row?.total ?? 0) >= POLISHES_PER_DAY) return false;
  await tx.insert(aiUsage).values({ userId, feature: 'cover_letter', outcome: 'started', model: aiConfig().model });
  return true;
});

const log = (userId: string, outcome: 'ok' | 'invalid_output' | 'provider_error', usage: Usage) =>
  db.insert(aiUsage).values({
    userId, feature: 'cover_letter', outcome, model: aiConfig().model,
    promptTokens: usage.promptTokens, completionTokens: usage.completionTokens,
    costMicroUsd: Math.round(estimateCostUsd(usage, ratesFor(aiConfig().model)) * 1_000_000),
  });

export const lettersRouter = router({
  polishStatus: authedProcedure.query(() => ({ available: aiConfig().enabled })),

  polish: authedProcedure
    .input(z.object({ jobId: z.string().uuid(), letter: z.string().trim().min(80).max(4000) }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      if (!aiConfig().enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const [job] = await db
        .select({ role: jobs.title, employer: jobs.employerName, summary: jobs.description, requirements: jobs.requirements })
        .from(jobs).where(and(eq(jobs.id, input.jobId), publiclyVisible(new Date()))).limit(1);
      if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'This job is no longer open.' });
      if (employerForbidsAi(`${job.summary}\n${job.requirements ?? ''}`)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'LETTER_AI_FORBIDDEN' });
      const [person] = await db.select({ account: users.name, email: users.email, name: talents.name, phone: talents.phone })
        .from(users).leftJoin(talents, eq(talents.userId, users.id)).where(eq(users.id, userId)).limit(1);
      if (!person) throw new TRPCError({ code: 'UNAUTHORIZED' });
      if (!(await reserve(userId))) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'LETTER_LIMIT' });

      const { text, restore } = hideIdentity(input.letter, { name: person.name ?? person.account, phone: person.phone, email: person.email });
      const material = [text, job.role, job.employer, 'I [NAME] [PHONE] [EMAIL] Dear Yours Zambia'].join(' ');
      try {
        const { data, usage } = await chatJson(polishSchema, polishMessages(text, job), { temperature: 0.4, reasoningEffort: 'low', maxTokens: 6000 });
        if (lostTokens(data.letter, text) || inventedDetails(data.letter, material).length > 0) {
          await log(userId, 'invalid_output', usage);
          throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'LETTER_NOT_FAITHFUL' });
        }
        await log(userId, 'ok', usage);
        return { letter: restore(data.letter).slice(0, 4000) };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        if (error instanceof AiInvalidOutputError) await log(userId, 'invalid_output', error.usage);
        else if (error instanceof AiProviderError) await log(userId, 'provider_error', error.usage);
        else if (!(error instanceof AiUnavailableError)) throw error;
        throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'LETTER_FAILED' });
      }
    }),
});
