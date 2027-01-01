// Keeps coach conversations (PDR-0069). Rows are only ever added, as the verified person (migration 0036
// policies), and never touch evidence, domain events or WRI.
import { and, asc, eq } from 'drizzle-orm';
import type { db as connectedDb } from '../../../db/connection.js';
import { levav28CoachTurns } from '../../../db/schema.js';
import { COACH_CONSENT_VERSION, COACH_PROMPT_VERSION, COACH_STEPS, storedCoachReplySchema, type CoachReply } from './coach.js';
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
