// Keeps coach conversations (PDR-0069). Rows are only ever added, as the verified person (migration 0036
// policies), and never touch evidence, domain events or WRI.
import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { db as connectedDb } from '../../../db/connection.js';
import { levav28CoachTurns, levav28WeekAnswers, levav28WeekDays, levav28Weeks } from '../../../db/schema.js';
import { COACH_CONSENT_VERSION, COACH_PROMPT_VERSION, COACH_STEPS, storedCoachReplySchema, type CoachReply } from './coach.js';
import { dayContentSchema, storedSettingSchema } from './generate.js';
import { withVerifiedUser } from './session.js';

type Db = typeof connectedDb;
export interface CoachTurn { day: number; step: number; said: string | null; reply: CoachReply }

export const loadCoachTurns = (db: Db, userId: string, weekId: string): Promise<CoachTurn[]> => withVerifiedUser(db, userId, async (tx) => {
  const rows = await tx.select({ day: levav28CoachTurns.day, step: levav28CoachTurns.step, said: levav28CoachTurns.said, reply: levav28CoachTurns.reply })
    .from(levav28CoachTurns).where(and(eq(levav28CoachTurns.weekId, weekId), eq(levav28CoachTurns.userId, userId)))
    .orderBy(asc(levav28CoachTurns.day), asc(levav28CoachTurns.step));
  return rows.map((row) => ({ ...row, reply: storedCoachReplySchema.parse(row.reply) }));
});

/** Whether the person has already agreed to the coach's present wording. */
export const hasAgreedToCoach = (db: Db, userId: string): Promise<boolean> => withVerifiedUser(db, userId, async (tx) => {
  const [row] = await tx.select({ id: levav28CoachTurns.id }).from(levav28CoachTurns)
    .where(and(eq(levav28CoachTurns.userId, userId), eq(levav28CoachTurns.consentVersion, COACH_CONSENT_VERSION))).limit(1);
  return Boolean(row);
});

/** Adds one exchange. If two arrive together the first stands. What was typed is never kept beside a care reply. */
export const saveCoachTurn = (db: Db, userId: string, turn: { weekId: string; day: number; step: number; said: string; reply: CoachReply; model: string }) =>
  withVerifiedUser(db, userId, async (tx) => {
    await tx.insert(levav28CoachTurns).values({
      ...turn, userId, said: turn.reply.kind === 'care' ? null : turn.said, consentVersion: COACH_CONSENT_VERSION, promptVersion: COACH_PROMPT_VERSION,
    }).onConflictDoNothing();
  });

/** One day's conversation as the person sees it. */
export function coachView(turns: CoachTurn[], day: number) {
  const mine = turns.filter((turn) => turn.day === day).map(({ step, said, reply }) => ({ step, said, reply }));
  return { turns: mine, finished: mine.length >= COACH_STEPS || mine.some((turn) => turn.reply.kind === 'care') };
}

const fromOtherWeeks = (userId: string, weekId?: string) => and(eq(levav28CoachTurns.userId, userId), weekId ? ne(levav28CoachTurns.weekId, weekId) : undefined);

export const hasEarlierTalks = (db: Db, userId: string, exceptWeekId?: string): Promise<boolean> => withVerifiedUser(db, userId, async (tx) =>
  (await tx.select({ id: levav28CoachTurns.id }).from(levav28CoachTurns).where(fromOtherWeeks(userId, exceptWeekId)).limit(1)).length > 0);

/** The newest talks from other weeks, each with the situation it was about. At most this many exchanges: 200 whole talks, or about ten months of finishing a week every week. */
const TALKS_MAX = 600;
export const earlierTalks = (db: Db, userId: string, exceptWeekId?: string) => withVerifiedUser(db, userId, async (tx) => {
  const rows = await tx.select({
    weekId: levav28CoachTurns.weekId, day: levav28CoachTurns.day, step: levav28CoachTurns.step, said: levav28CoachTurns.said, reply: levav28CoachTurns.reply,
    setting: levav28Weeks.setting, content: levav28WeekDays.content, optionId: levav28WeekAnswers.optionId, weekAt: levav28Weeks.createdAt,
  }).from(levav28CoachTurns)
    .innerJoin(levav28Weeks, eq(levav28Weeks.id, levav28CoachTurns.weekId))
    .innerJoin(levav28WeekDays, and(eq(levav28WeekDays.weekId, levav28CoachTurns.weekId), eq(levav28WeekDays.day, levav28CoachTurns.day)))
    .innerJoin(levav28WeekAnswers, and(eq(levav28WeekAnswers.weekId, levav28CoachTurns.weekId), eq(levav28WeekAnswers.day, levav28CoachTurns.day)))
    .where(fromOtherWeeks(userId, exceptWeekId)).orderBy(desc(levav28Weeks.createdAt), asc(levav28CoachTurns.day), asc(levav28CoachTurns.step)).limit(TALKS_MAX);
  const talks: { id: string; week: string; day: number; name: string; stimulus: string; chosen: string; turns: Omit<CoachTurn, 'day'>[] }[] = [];
  for (const row of rows) {
    const id = `${row.weekId}:${row.day}`;
    let talk = talks.find((item) => item.id === id);
    if (!talk) {
      const content = dayContentSchema.parse(row.content);
      talk = { id, week: storedSettingSchema.parse(row.setting).title, day: row.day, name: content.from.name, stimulus: content.stimulus, chosen: content.options.find((o) => o.id === row.optionId)?.text ?? '', turns: [] };
      talks.push(talk);
    }
    talk.turns.push({ step: row.step, said: row.said, reply: storedCoachReplySchema.parse(row.reply) });
  }
  return talks;
});
