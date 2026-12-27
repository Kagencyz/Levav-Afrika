// PDR-0053: better wording for the member's own CV. AI suggests, the member decides, and only then is it saved.
import { TRPCError } from '@trpc/server';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { talentExperience, talents, users } from '../../db/schema.js';
import { requireAdult } from '../lib/ageGate.js';
import { AiInvalidOutputError, chatJson, letterAiConfig } from '../lib/ai/kimi.js';
import { AiLimitError, isAiFailure, withAiGuard } from '../lib/ai/guard.js';
import { JOBS_AT_ONCE, faithful, prepareCv, replySchema, type CvText } from '../lib/ai/improveCv.js';
import { profileRows } from '../lib/cv/profileRows.js';
import { emitEvent } from '../lib/evidence/pipeline.js';
import { scheduleDrain } from '../lib/evidence/drain.js';
import { authedProcedure, router } from '../trpc.js';

export const IMPROVES_PER_DAY = 5;

async function ownTalent(userId: string) {
  const [row] = await db.select({ talent: talents, email: users.email, account: users.name }).from(talents).innerJoin(users, eq(users.id, talents.userId)).where(eq(talents.userId, userId)).limit(1);
  if (!row) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'PROFILE_REQUIRED' });
  return row;
}

/** The CV as text for AI. Names and contacts are taken out by the caller before it is sent. */
export async function cvText(talent: typeof talents.$inferSelect) {
  const { experience, education } = await profileRows(talent.id);
  const cv: CvText = {
    headline: talent.headline,
    summary: talent.bio,
    jobs: experience.slice(0, JOBS_AT_ONCE).map((job) => ({ id: job.id, title: job.title, organisation: job.organisationName, years: `${job.startYear} to ${job.isCurrent ? 'now' : job.endYear ?? 'not given'}`, description: job.description?.slice(0, 2000) ?? null })),
    education: education.slice(0, 5).map((item) => [item.qualification, item.fieldOfStudy, item.institution].filter(Boolean).join(', ')),
    skills: talent.skills.slice(0, 30),
  };
  return { cv, experience };
}

/** The same limits as the profile page, so what is accepted here can still be saved there. No control characters: Postgres refuses NUL. */
const change = (max: number, min: number, allowed: RegExp) => z.object({ before: z.string().max(5000).regex(/^[^\u0000]*$/).nullable(), after: z.string().trim().min(min).max(max).regex(allowed) }).strict();
const ONE_LINE = /^[^\u0000-\u001f\u007f]*$/;
const LINES = /^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/;

export const cvRouter = router({
  improveStatus: authedProcedure.query(() => ({ available: letterAiConfig().enabled })),

  /** Suggestions only. Nothing is stored. */
  improve: authedProcedure.mutation(async ({ ctx }) => {
    const { userId } = ctx.user;
    await requireAdult(userId);
    const config = letterAiConfig();
    if (!config.enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    const { talent, email, account } = await ownTalent(userId);
    const { cv, experience } = await cvText(talent);
    if (!cv.summary?.trim() && !cv.jobs.some((job) => job.description?.trim())) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'CV_TOO_THIN' });
    const { messages, restore } = prepareCv(cv, { names: [talent.name, account], phone: talent.phone, email });
    try {
      const { data } = await withAiGuard({ userId, feature: 'cv_improve', config, perDay: IMPROVES_PER_DAY }, (options) =>
        chatJson(replySchema, messages, { ...options, temperature: 0.3, reasoningEffort: 'low', maxTokens: 6000 }));
      const found = faithful(data, cv, restore);
      return {
        concerns: found.concerns,
        headline: found.headline ? { before: cv.headline, after: found.headline } : null,
        summary: found.summary ? { before: cv.summary, after: found.summary } : null,
        jobs: found.jobs.map((item) => {
          const job = cv.jobs.find((other) => other.id === item.id)!;
          return { id: job.id, title: job.title, organisation: job.organisation, before: experience.find((row) => row.id === job.id)!.description, after: item.description };
        }),
        questions: found.questions,
      };
    } catch (error) {
      if (error instanceof AiLimitError && error.limit === 'day') throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'CV_LIMIT' });
      if (error instanceof AiLimitError || error instanceof AiInvalidOutputError || isAiFailure(error)) throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'CV_FAILED' });
      throw error;
    }
  }),

  /** Saves one accepted change. `before` is what the member saw, so an edit made elsewhere is never overwritten. */
  accept: authedProcedure
    .input(z.discriminatedUnion('part', [
      change(160, 3, ONE_LINE).extend({ part: z.literal('headline') }).strict(),
      change(4000, 1, LINES).extend({ part: z.literal('summary') }).strict(),
      change(2000, 1, LINES).extend({ part: z.literal('job'), id: z.string().uuid() }).strict(),
    ]))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const { talent } = await ownTalent(ctx.user.userId);
      const now = new Date();
      const changed = () => new TRPCError({ code: 'CONFLICT', message: 'CV_CHANGED' });
      if (input.part !== 'job') {
        const column = input.part === 'headline' ? talents.headline : talents.bio;
        const [row] = await db.update(talents)
          .set({ ...(input.part === 'headline' ? { headline: input.after } : { bio: input.after }), updatedAt: now })
          .where(and(eq(talents.id, talent.id), sql`${column} is not distinct from ${input.before}`)).returning({ id: talents.id });
        if (!row) throw changed();
        return { ok: true as const };
      }
      await db.transaction(async (tx) => {
        const [row] = await tx.update(talentExperience).set({ description: input.after, updatedAt: now })
          .where(and(eq(talentExperience.id, input.id), eq(talentExperience.talentId, talent.id), isNull(talentExperience.archivedAt), sql`${talentExperience.description} is not distinct from ${input.before}`)).returning();
        if (!row) throw changed();
        // The same self-declared record as an edit on the profile page (WP-0202). Better wording is not evidence.
        await emitEvent(tx, {
          eventType: 'profile.experience.saved',
          subjectUserId: ctx.user.userId,
          payload: {
            sourceRef: `talent_experience:${row.id}`,
            occurredAt: now.toISOString(),
            workContext: { roleId: talent.roleId, seniority: talent.seniority, province: talent.province, headline: talent.headline },
            claim: { title: row.title, organisationName: row.organisationName, startYear: row.startYear, endYear: row.endYear, isCurrent: row.isCurrent, description: row.description },
          },
          idempotencyKey: `profile.experience.saved:${row.id}:${now.getTime()}`,
        });
      });
      scheduleDrain();
      return { ok: true as const };
    }),
});
