/**
 * Levav 28 practice weeks (PDR-0039) and level confirmation (PDR-0016). The user id comes only from the
 * verified session (ctx.user), never from the request. Inputs are strict, so an extra field such as
 * userId is refused rather than ignored. No procedure returns an outcome, KPI or dimension.
 */
import { TRPCError } from '@trpc/server';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { aiUsage } from '../../db/schema.js';
import { requireAdult } from '../lib/ageGate.js';
import { AiInvalidOutputError, AiProviderError, AiUnavailableError, aiConfig, estimateCostUsd, ratesFor, type Usage } from '../lib/ai/kimi.js';
import { confirmLevel } from '../lib/levav28/attempts.js';
import { PROMPT_VERSION, RoleUnclearError, SENIORITIES, dayFromPack, generateDay, generateSetting, settingFromPack, type Seniority } from '../lib/levav28/generate.js';
import { LEVELS, packForLevel, type Level } from '../lib/levav28/model.js';
import { PACKS } from '../lib/levav28/packs.js';
import { drawFrame } from '../lib/levav28/frames.js';
import { describeProfile, profileVersion, profileWork } from '../lib/levav28/profile.js';
import { atWeekCap, earlierDays, loadWeek, nextDay, recentPractice, saveAnswer, saveDay, saveWeek, weekView } from '../lib/levav28/week.js';
import { authedProcedure, router } from '../trpc.js';

/**
 * Pieces of AI writing per person per rolling day: two full weeks (six each) and a few more. A
 * workplace takes one or two provider requests. A day takes two to eight: writing and a second reading,
 * each repaired at most once, in at most two rounds.
 */
export const LEVAV28_CALLS_PER_DAY = 16;
/** Changes whenever `practice.consent` changes meaning, so a stored consent names its wording. */
export const LEVAV28_CONSENT_VERSION = 'levav28.consent.v2';

/**
 * Generated weeks have their own switch, separate from the shared AI key, so the key alone never opens
 * them. It is turned on only after a person has read a sample (PDR-0039).
 */
export const generationEnabled = () => process.env.LEVAV28_GENERATION === 'on' && aiConfig().enabled;

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_USAGE: Usage = { promptTokens: 0, completionTokens: 0 };

const startedToday = (userId: string) => and(
  eq(aiUsage.userId, userId),
  eq(aiUsage.feature, 'levav28'),
  eq(aiUsage.outcome, 'started'),
  gte(aiUsage.createdAt, new Date(Date.now() - DAY_MS)),
);

/** Takes one of today's calls before any work, atomically, so parallel requests cannot pass the cap. */
async function reserveCall(userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`levav28:${userId}`}))`);
    const [row] = await tx.select({ total: count() }).from(aiUsage).where(startedToday(userId));
    if (Number(row?.total ?? 0) >= LEVAV28_CALLS_PER_DAY) return false;
    await tx.insert(aiUsage).values({ userId, feature: 'levav28', outcome: 'started', model: aiConfig().model });
    return true;
  });
}

async function logOutcome(userId: string, outcome: 'ok' | 'invalid_output' | 'provider_error' | 'rejected_input', usage: Usage) {
  const { model } = aiConfig();
  await db.insert(aiUsage).values({
    userId, feature: 'levav28', outcome, model, ...usage,
    costMicroUsd: Math.round(estimateCostUsd(usage, ratesFor(model)) * 1_000_000),
  });
}

/** Runs one AI call inside the cap, logs its cost, and turns every failure into a stable code. */
async function withAi<T extends { usage: Usage }>(userId: string, call: () => Promise<T>): Promise<T> {
  if (!generationEnabled()) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
  if (!(await reserveCall(userId))) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'LEVAV28_LIMIT' });
  try {
    const result = await call();
    await logOutcome(userId, 'ok', result.usage);
    return result;
  } catch (error) {
    if (error instanceof RoleUnclearError) {
      await logOutcome(userId, 'rejected_input', error.usage);
      throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'LEVAV28_ROLE_UNCLEAR' });
    }
    if (error instanceof AiInvalidOutputError) {
      await logOutcome(userId, 'invalid_output', error.usage);
      throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'LEVAV28_NOT_WRITTEN' });
    }
    if (error instanceof AiProviderError) {
      await logOutcome(userId, 'provider_error', error.usage);
      throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'LEVAV28_NOT_WRITTEN' });
    }
    if (error instanceof AiUnavailableError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    await logOutcome(userId, 'provider_error', NO_USAGE);
    throw error;
  }
}

const LEVEL_SENIORITY: Record<Level, Seniority> = {
  staff_accountant: 'doing',
  senior_accountant: 'doing',
  accounting_manager: 'heading',
  stores_supervisor: 'supervising',
  stores_manager: 'heading',
};
const LEVEL_TITLE: Record<Level, string> = {
  staff_accountant: 'Staff accountant',
  senior_accountant: 'Senior accountant',
  accounting_manager: 'Accounting manager',
  stores_supervisor: 'Stores supervisor',
  stores_manager: 'Stores manager',
};

async function currentView(userId: string, weekId?: string) {
  const week = await loadWeek(db, userId, weekId);
  if (!week) throw new TRPCError({ code: 'NOT_FOUND', message: 'LEVAV28_WEEK_NOT_FOUND' });
  return weekView(week);
}

const weekId = z.string().uuid();
const weekLimit = () => new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'LEVAV28_WEEK_LIMIT' });

export const levav28Router = router({
  confirmLevel: authedProcedure
    .input(z.object({ level: z.enum(LEVELS) }).strict())
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const confirmationId = await confirmLevel(db, ctx.user.userId, input.level);
      return { confirmationId, level: input.level };
    }),

  /** The person's latest week, and exactly what their profile would send to write a new one. */
  current: authedProcedure.query(async ({ ctx }) => {
    const aiAvailable = generationEnabled();
    const [week, profile] = await Promise.all([loadWeek(db, ctx.user.userId), aiAvailable ? profileWork(db, ctx.user.userId) : null]);
    return { aiAvailable, profile: profile && { ...profile, version: profileVersion(profile) }, week: week && weekView(week) };
  }),

  /** Proposes a workplace from the profile, or from the person's own words. Nothing starts until they open day 1. */
  setUp: authedProcedure
    .input(z.object({
      /** Left out to use the profile, naming the version the page showed. */
      profileVersion: z.string().max(64).optional(),
      work: z.string().trim().min(3).max(600).optional(),
      goal: z.string().trim().max(400).default(''),
      /** May be left out only when the profile says it. */
      seniority: z.enum(SENIORITIES).optional(),
      consent: z.literal(true),
    }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const profile = input.work ? null : await profileWork(db, userId);
      // Only what the person saw and agreed to may be sent.
      if (profile && input.profileVersion !== profileVersion(profile)) throw new TRPCError({ code: 'CONFLICT', message: 'LEVAV28_PROFILE_CHANGED' });
      const work = input.work ?? (profile && describeProfile(profile));
      const seniority = input.seniority ?? profile?.seniority;
      if (!work || !seniority) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'LEVAV28_WORK_REQUIRED' });
      if (generationEnabled() && (await atWeekCap(db, userId))) throw weekLimit();
      const { titles } = await recentPractice(db, userId);
      const { setting } = await withAi(userId, () => generateSetting({ work, goal: input.goal, seniority, earlierWeeks: titles }));
      const saved = await saveWeek(db, userId, {
        source: 'generated', seniority, setting: { ...setting, promptVersion: PROMPT_VERSION }, model: aiConfig().model, consentVersion: LEVAV28_CONSENT_VERSION,
      });
      if (!saved) throw weekLimit();
      return currentView(userId);
    }),

  /** Starts one of the ready-made weeks. Uses no AI, so it works when the provider does not. */
  startReadyMade: authedProcedure
    .input(z.object({ level: z.enum(LEVELS) }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const packId = packForLevel(input.level, true);
      const saved = await saveWeek(db, userId, {
        source: 'scripted', packId, confirmedLevel: input.level, seniority: LEVEL_SENIORITY[input.level], setting: settingFromPack(PACKS[packId], LEVEL_TITLE[input.level]),
      });
      if (!saved) throw weekLimit();
      return currentView(userId);
    }),

  /** Opens the next day. Safe to repeat: an open or finished week is returned as it stands. */
  openDay: authedProcedure
    .input(z.object({ weekId }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const week = await loadWeek(db, userId, input.weekId);
      if (!week) throw new TRPCError({ code: 'NOT_FOUND', message: 'LEVAV28_WEEK_NOT_FOUND' });
      const day = nextDay(week);
      if (day === null) return weekView(week);
      let content;
      if (week.packId) content = dayFromPack(PACKS[week.packId], day);
      else {
        const { kpis } = await recentPractice(db, userId, week.id);
        const drawn = drawFrame({ day, seniority: week.seniority, thisWeek: week.days.map((d) => d.content.kpi), recent: kpis });
        ({ content } = await withAi(userId, () => generateDay({ setting: week.setting, seniority: week.seniority, day, earlier: earlierDays(week), drawn })));
      }
      await saveDay(db, userId, week.id, day, content);
      return currentView(userId, week.id);
    }),

  answer: authedProcedure
    .input(z.object({ weekId, day: z.number().int().min(1).max(5), optionId: z.string().max(60) }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const result = await saveAnswer(db, userId, input.weekId, input.day, input.optionId);
      if (result === 'not_found') throw new TRPCError({ code: 'NOT_FOUND', message: 'LEVAV28_ANSWER_NOT_FOUND' });
      if (result === 'already_answered') throw new TRPCError({ code: 'CONFLICT', message: 'LEVAV28_ALREADY_ANSWERED' });
      return currentView(userId, input.weekId);
    }),
});
