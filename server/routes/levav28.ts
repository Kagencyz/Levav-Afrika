/**
 * Levav 28 practice weeks (PDR-0039) and level confirmation (PDR-0016). The user id comes only from the
 * verified session (ctx.user), never from the request. Inputs are strict, so an extra field such as
 * userId is refused rather than ignored. No procedure returns an outcome, KPI or dimension.
 */
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { talents, users } from '../../db/schema.js';
import { withoutNames } from '../lib/ai/polishLetter.js';
import { requireAdult } from '../lib/ageGate.js';
import { AiUnavailableError, levav28AiConfig, type AiConfig, type CallOptions } from '../lib/ai/kimi.js';
import { AiLimitError, isAiFailure, withAiGuard } from '../lib/ai/guard.js';
import { confirmLevel } from '../lib/levav28/attempts.js';
import { PROMPT_VERSION, RoleUnclearError, SENIORITIES, SENIORITY_BRIEF, dayFromPack, generateDay, generateSetting, settingFromPack, type Seniority } from '../lib/levav28/generate.js';
import { LEVELS, packForLevel, type Level } from '../lib/levav28/model.js';
import { PACKS } from '../lib/levav28/packs.js';
import { COACH_STEPS, COACH_TEXT_MAX, askCoach, keepable, type CoachStep } from '../lib/levav28/coach.js';
import { earlierTalks, hasAgreedToCoach, hasEarlierTalks, loadCoachTurns, saveCoachTurn } from '../lib/levav28/coachStore.js';
import { drawFrame } from '../lib/levav28/frames.js';
import { describeProfile, profileVersion, profileWork } from '../lib/levav28/profile.js';
import { readyDay, readySetting } from '../lib/levav28/readyDays.js';
import { GENERAL_WEEK, atWeekCap, earlierDays, loadWeek, mayWriteWeek, nextDay, nextPersonalWeek, recentPractice, saveAnswer, saveDay, saveWeek, weekView, type NewWeek } from '../lib/levav28/week.js';
import { authedProcedure, publicProcedure, router } from '../trpc.js';

/** AI pieces per person in any 24 hours: a workplace or a day that follows from earlier decisions (PDR-0048). */
export const LEVAV28_CALLS_PER_DAY = 20;
/** The longest reply asked of any provider. */
export const LEVAV28_MAX_OUTPUT_TOKENS = 1500;
/**
 * Changes whenever the consent wording changes meaning. v3 covers both AI services, which are named on
 * /how-we-use-ai (PDR-0049). Earlier versions named Kimi alone.
 */
export const LEVAV28_CONSENT_VERSION = 'levav28.consent.v3';

/**
 * Generated weeks have their own switch, separate from the shared AI key, so the key alone never opens
 * them. It is turned on only after a person has read a sample (PDR-0039).
 */
export const generationEnabled = () => process.env.LEVAV28_GENERATION === 'on' && levav28AiConfig().enabled;

/** Coach replies for one person in any 24 hours: five decisions talked through to the end (PDR-0069). */
export const COACH_CALLS_PER_DAY = 15;
/** The coach has its own switch: `on` for everyone, `admin` so it can be tried on the live site first. Anything else is off. */
export const coachEnabled = (accessLevel: string) => {
  const mode = process.env.LEVAV28_COACH;
  return (mode === 'on' || (mode === 'admin' && accessLevel === 'admin')) && levav28AiConfig().enabled;
};

/** Someone who agreed to Kimi by name is never sent to another service, even after the switch moves. */
const configFor = (consentVersion: string | null) =>
  consentVersion === LEVAV28_CONSENT_VERSION || consentVersion === 'levav28.consent.v2.claude' ? levav28AiConfig() : levav28AiConfig({ ...process.env, LEVAV28_AI_PROVIDER: 'kimi' });

/** Runs one piece of AI writing inside every limit, and logs its cost whatever happens. */
const withAi = <T>(userId: string, config: AiConfig, write: (options: CallOptions) => Promise<T>): Promise<T> => {
  if (!generationEnabled()) throw new AiUnavailableError();
  return withAiGuard({ userId, feature: 'levav28', config, perDay: LEVAV28_CALLS_PER_DAY },
    (options) => write({ ...options, maxTokens: LEVAV28_MAX_OUTPUT_TOKENS }), (error) => error instanceof RoleUnclearError);
};

/** Why a ready-made week or day was used instead: they have had this month's week, a limit, or a failure. */
type Fallback = 'week' | 'limit' | 'failed';
/** Null when the error is not about the AI, so a fault of ours is never hidden. */
const fallbackFor = (error: unknown): Fallback | null => (error instanceof AiLimitError ? 'limit' : isAiFailure(error) ? 'failed' : null);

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

/** The ready-made week closest to the person's work: accounts, stores, or one that suits any job. */
function readyWeekFor(work: string, seniority: Seniority): NewWeek {
  const heads = seniority === 'heading';
  const accounts = /\b(?:accountant\w*|accounting|accounts (?:clerk|assistant|officer|manager|payable|receivable|department|team)|book-?keep\w*|auditor|finance (?:officer|assistant|manager|clerk))\b/i.test(work);
  const stores = /\b(?:stores|store-?(?:keeper|man|room)|stock (?:controller|clerk|manager)|warehouse\w*|inventory (?:clerk|officer|controller|manager))\b/i.test(work);
  // The ready-made stores weeks are for people who supervise, so anyone else gets the general week.
  const level: Level | null = accounts ? (heads ? 'accounting_manager' : 'staff_accountant')
    : stores && heads ? 'stores_manager' : stores && seniority === 'supervising' ? 'stores_supervisor' : null;
  if (!level) return { source: 'scripted' as const, packId: GENERAL_WEEK, seniority, setting: readySetting(seniority) };
  const packId = packForLevel(level, true);
  return { source: 'scripted' as const, packId, seniority: LEVEL_SENIORITY[level], setting: settingFromPack(PACKS[packId], LEVEL_TITLE[level]) };
}

/** Every name the person has given Levav, so none of them goes to the AI service. */
async function ownNames(userId: string): Promise<(string | null)[]> {
  const [row] = await db.select({ account: users.name, talent: talents.name }).from(users).leftJoin(talents, eq(talents.userId, users.id)).where(eq(users.id, userId)).limit(1);
  return [row?.account ?? null, row?.talent ?? null];
}

async function currentView(userId: string, weekId?: string) {
  const week = await loadWeek(db, userId, weekId);
  if (!week) throw new TRPCError({ code: 'NOT_FOUND', message: 'LEVAV28_WEEK_NOT_FOUND' });
  return weekView(week, await loadCoachTurns(db, userId, week.id));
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
    const { userId } = ctx.user;
    const [week, profile, opensAt] = await Promise.all([loadWeek(db, userId), aiAvailable ? profileWork(db, userId) : null, aiAvailable ? nextPersonalWeek(db, userId) : null]);
    const coach = { available: coachEnabled(ctx.user.accessLevel), agreed: await hasAgreedToCoach(db, userId), earlierTalks: await hasEarlierTalks(db, userId, week?.id) };
    return { aiAvailable, coach, nextPersonalWeek: opensAt, profile: profile && { ...profile, version: profileVersion(profile) }, week: week && weekView(week, await loadCoachTurns(db, userId, week.id)) };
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
      /** Which consent wording the page showed. A page left open from before is refused, not assumed. */
      terms: z.literal(3),
    }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const profile = input.work ? null : await profileWork(db, userId);
      // Only what the person saw and agreed to may be sent.
      if (profile && input.profileVersion !== profileVersion(profile)) throw new TRPCError({ code: 'CONFLICT', message: 'LEVAV28_PROFILE_CHANGED' });
      const names = await ownNames(userId);
      const described = input.work ?? (profile && describeProfile(profile));
      const work = described && withoutNames(described, names);
      const seniority = input.seniority ?? profile?.seniority;
      if (!work || !seniority) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'LEVAV28_WORK_REQUIRED' });
      if (!generationEnabled()) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const config = levav28AiConfig();
      if (await atWeekCap(db, userId)) throw weekLimit();
      const useReadyMade = async (fallback: Fallback) => {
        if (!(await saveWeek(db, userId, readyWeekFor(work, seniority)))) throw weekLimit();
        return { ...(await currentView(userId)), fallback };
      };
      if (await nextPersonalWeek(db, userId)) return useReadyMade('week');
      const { titles } = await recentPractice(db, userId);
      let written;
      try {
        written = await withAi(userId, config, (options) => generateSetting({ work, goal: withoutNames(input.goal, names), seniority, earlierWeeks: titles }, options));
      } catch (error) {
        if (error instanceof RoleUnclearError) throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'LEVAV28_ROLE_UNCLEAR' });
        const fallback = fallbackFor(error);
        if (!fallback) throw error;
        return useReadyMade(fallback);
      }
      const saved = await saveWeek(db, userId, {
        source: 'generated', seniority, setting: { ...written.setting, promptVersion: PROMPT_VERSION }, model: config.model, consentVersion: LEVAV28_CONSENT_VERSION,
      });
      if (!saved) throw weekLimit();
      return { ...(await currentView(userId)), fallback: null };
    }),

  /** Starts one of the ready-made weeks. Uses no AI, so it works when the provider does not. */
  startReadyMade: authedProcedure
    .input(z.object({ level: z.enum([...LEVELS, 'general']) }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      if (input.level === 'general') {
        if (!(await saveWeek(db, userId, { source: 'scripted', packId: GENERAL_WEEK, seniority: 'doing', setting: readySetting('doing') }))) throw weekLimit();
        return currentView(userId);
      }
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
      if (day === null) return currentView(userId, week.id);
      if (week.packId && week.packId !== GENERAL_WEEK) {
        await saveDay(db, userId, week.id, day, dayFromPack(PACKS[week.packId], day));
        return currentView(userId, week.id);
      }
      const { kpis } = await recentPractice(db, userId, week.id);
      const thisWeek = week.days.map((d) => d.content.kpi);
      let content = null;
      // A second personal week cannot start inside 28 days, however many were set up before.
      if (week.source === 'generated' && (await mayWriteWeek(db, userId, week.id))) {
        try {
          const drawn = drawFrame({ day, seniority: week.seniority, thisWeek, recent: kpis });
          ({ content } = await withAi(userId, configFor(week.consentVersion), (options) => generateDay({ setting: week.setting, seniority: week.seniority, day, earlier: earlierDays(week), drawn }, options)));
        } catch (error) {
          if (!fallbackFor(error)) throw error;
        }
      }
      // A limit or a failure never stops the week: everything so far is saved, and a reviewed day follows.
      if (!content || !(await saveDay(db, userId, week.id, day, content))) {
        await saveDay(db, userId, week.id, day, readyDay(week.setting, thisWeek, kpis));
      }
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

  /** Whether the page that explains AI should describe the coach to this visitor. */
  coachOpen: publicProcedure.query(({ ctx }) => coachEnabled(ctx.user?.accessLevel ?? 'standard')),

  /** Talks from weeks before the one on the page, newest first, so what Levav keeps can be read again. */
  earlierTalks: authedProcedure.input(z.object({ exceptWeekId: weekId.optional() }).strict()).query(({ ctx, input }) => earlierTalks(db, ctx.user.userId, input.exceptWeekId)),

  /**
   * One exchange with the coach about a decision already made. Practice only: it returns words, never a
   * score, and writes no evidence. Nothing is kept when the coach cannot answer, so the person can send again.
   */
  coachSay: authedProcedure
    .input(z.object({
      weekId, day: z.number().int().min(1).max(5), step: z.number().int().min(1).max(COACH_STEPS),
      // No control characters: Postgres refuses NUL, and the AI would already have been paid for.
      text: z.string().trim().min(3).max(COACH_TEXT_MAX).regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]*$/),
      /** Needed the first time, for the wording the page showed. */
      terms: z.literal(1).optional(),
    }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      if (!coachEnabled(ctx.user.accessLevel)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      const week = await loadWeek(db, userId, input.weekId);
      const day = week?.days.find((d) => d.day === input.day);
      if (!week || !day?.answer) throw new TRPCError({ code: 'NOT_FOUND', message: 'LEVAV28_ANSWER_NOT_FOUND' });
      if (!input.terms && !(await hasAgreedToCoach(db, userId))) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'LEVAV28_COACH_CONSENT' });
      const dayTurns = async () => (await loadCoachTurns(db, userId, week.id)).filter((turn) => turn.day === input.day);
      const movedOn = () => new TRPCError({ code: 'CONFLICT', message: 'LEVAV28_COACH_MOVED_ON' });
      const turns = await dayTurns();
      // Sent twice, or answered in another tab: show what is saved.
      if (turns.length !== input.step - 1 || turns.some((turn) => turn.reply.kind === 'care')) throw movedOn();

      const said = keepable(input.text);
      const names = await ownNames(userId);
      const chosen = day.content.options.find((o) => o.id === day.answer)!;
      const config = levav28AiConfig();
      const step = input.step as CoachStep;
      try {
        await withAiGuard({ userId, feature: 'levav28_coach', config, perDay: COACH_CALLS_PER_DAY, oneAtATime: true }, async (options) => {
          // Looked at again once this request has its turn: a copy of it may have been answered in between.
          if ((await dayTurns()).length !== turns.length) throw movedOn();
          const { reply } = await askCoach(step, {
            setting: week.setting, position: SENIORITY_BRIEF[week.seniority], from: day.content.from, stimulus: day.content.stimulus,
            options: day.content.options.map((o) => o.text), chosen: chosen.text, feedback: chosen.feedback,
            earlier: turns.map((turn) => ({ said: withoutNames(turn.said ?? '', names), reply: turn.reply })), said: withoutNames(said, names),
          }, { ...options, maxTokens: LEVAV28_MAX_OUTPUT_TOKENS });
          if (reply.kind === 'unrelated') throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'LEVAV28_COACH_UNRELATED' });
          // Saved before the turn is given up, so no copy can start in between.
          await saveCoachTurn(db, userId, { weekId: week.id, day: input.day, step, said, reply, model: config.model });
        }, (error) => error instanceof TRPCError);
      } catch (error) {
        const why = fallbackFor(error);
        if (!why) throw error;
        throw new TRPCError(why === 'limit' && (error as AiLimitError).limit !== 'busy' ? { code: 'TOO_MANY_REQUESTS', message: 'LEVAV28_COACH_LIMIT' } : { code: 'BAD_GATEWAY', message: 'LEVAV28_COACH_FAILED' });
      }
      return currentView(userId, week.id);
    }),
});
