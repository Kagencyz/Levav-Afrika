// Stores and reads a person's Levav 28 practice weeks. Every read and write
// runs as the verified person (migration 0022 policies). Practice only: it
// writes no evidence and no domain event (PDR-0023, L28-003).
import { and, asc, count, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { db as connectedDb } from '../../../db/connection.js';
import { levav28LevelConfirmations, levav28WeekAnswers, levav28WeekDays, levav28Weeks } from '../../../db/schema.js';
import { WEEK_DAYS } from './frames.js';
import { dayContentSchema, storedSettingSchema, type DayContent, type EarlierDay, type Seniority, type Setting } from './generate.js';
import { coachView, type CoachTurn } from './coachStore.js';
import type { Level, PackId } from './model.js';

/** Marks a ready-made week for any work; its days come from readyDays.ts, not from a pack. */
export const GENERAL_WEEK = 'general.v1';
import { withVerifiedUser, type Tx } from './session.js';

type Db = typeof connectedDb;

export interface StoredWeek {
  id: string;
  source: 'generated' | 'scripted';
  packId: PackId | typeof GENERAL_WEEK | null;
  /** Which consent the person gave, so later days go only to the service it named. */
  consentVersion: string | null;
  seniority: Seniority;
  setting: Setting;
  days: Array<{ day: number; content: DayContent; answer: string | null }>;
}

async function load(tx: Tx, userId: string, weekId?: string): Promise<StoredWeek | null> {
  const [week] = await tx.select().from(levav28Weeks)
    .where(weekId ? and(eq(levav28Weeks.id, weekId), eq(levav28Weeks.userId, userId)) : eq(levav28Weeks.userId, userId))
    .orderBy(desc(levav28Weeks.createdAt)).limit(1);
  if (!week) return null;
  const rows = await tx.select({ day: levav28WeekDays.day, content: levav28WeekDays.content, answer: levav28WeekAnswers.optionId })
    .from(levav28WeekDays)
    .leftJoin(levav28WeekAnswers, and(eq(levav28WeekAnswers.weekId, levav28WeekDays.weekId), eq(levav28WeekAnswers.day, levav28WeekDays.day)))
    .where(eq(levav28WeekDays.weekId, week.id))
    .orderBy(asc(levav28WeekDays.day));
  return {
    id: week.id,
    source: week.source as StoredWeek['source'],
    packId: week.packId as StoredWeek['packId'],
    consentVersion: week.consentVersion,
    seniority: week.seniority as Seniority,
    setting: storedSettingSchema.parse(week.setting),
    days: rows.map((r) => ({ day: r.day, content: dayContentSchema.parse(r.content), answer: r.answer })),
  };
}

/** The named week, or the person's latest. Null when it is not theirs. */
export const loadWeek = (db: Db, userId: string, weekId?: string) => withVerifiedUser(db, userId, (tx) => load(tx, userId, weekId));

export type NewWeek = { seniority: Seniority; setting: Setting & { promptVersion?: string } } & (
  | { source: 'generated'; model: string; consentVersion: string }
  /** A level is recorded only when the person confirmed it (PDR-0016), never when Levav chose the week for them. */
  | { source: 'scripted'; packId: PackId | typeof GENERAL_WEEK; confirmedLevel?: Level }
);

/** Weeks one person may set up in any 24 hours, of either kind. Stops a script filling the table. */
export const WEEKS_PER_DAY = 10;

async function weekCapReached(tx: Tx, userId: string): Promise<boolean> {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [row] = await tx.select({ total: count() }).from(levav28Weeks).where(and(eq(levav28Weeks.userId, userId), gte(levav28Weeks.createdAt, since)));
  return Number(row?.total ?? 0) >= WEEKS_PER_DAY;
}

/** A person's own week, written by AI, may start once in this many days (PDR-0048). Ready-made weeks are not limited by it. */
export const PERSONAL_WEEK_DAYS = 28;

/** A day the AI wrote. A ready-made day standing in for one never uses up the person's week. */
const aiWritten = sql`${levav28WeekDays.content}->>'writtenBy' is not null`;

/**
 * When the person may start another AI-written week, or null when they may now. A week counts from its
 * first AI-written day, so turning down a workplace, or a week the AI could not write, costs nothing.
 */
async function personalWeekOpensAt(tx: Tx, userId: string, exceptWeekId?: string): Promise<Date | null> {
  const startedAt = sql<Date>`min(${levav28WeekDays.createdAt})`.mapWith(levav28WeekDays.createdAt);
  const [row] = await tx.select({ startedAt }).from(levav28WeekDays)
    .innerJoin(levav28Weeks, eq(levav28Weeks.id, levav28WeekDays.weekId))
    .where(and(eq(levav28WeekDays.userId, userId), eq(levav28Weeks.source, 'generated'), aiWritten, exceptWeekId ? ne(levav28Weeks.id, exceptWeekId) : undefined))
    .groupBy(levav28WeekDays.weekId).orderBy(desc(startedAt)).limit(1);
  if (!row) return null;
  const opens = new Date(row.startedAt.getTime() + PERSONAL_WEEK_DAYS * 24 * 60 * 60 * 1000);
  return opens > new Date() ? opens : null;
}
export const nextPersonalWeek = (db: Db, userId: string) => withVerifiedUser(db, userId, (tx) => personalWeekOpensAt(tx, userId));

/** Whether the AI may write in this week: it already has, or no other week has used the 28 days. */
async function mayWrite(tx: Tx, userId: string, weekId: string): Promise<boolean> {
  const [begun] = await tx.select({ id: levav28WeekDays.id }).from(levav28WeekDays)
    .where(and(eq(levav28WeekDays.userId, userId), eq(levav28WeekDays.weekId, weekId), aiWritten)).limit(1);
  return Boolean(begun) || !(await personalWeekOpensAt(tx, userId, weekId));
}
export const mayWriteWeek = (db: Db, userId: string, weekId: string) => withVerifiedUser(db, userId, (tx) => mayWrite(tx, userId, weekId));

/** Situations and week titles from the person's last few generated weeks, so a new one is not a repeat. */
export async function recentPractice(db: Db, userId: string, exceptWeekId?: string): Promise<{ kpis: string[]; titles: string[] }> {
  return withVerifiedUser(db, userId, async (tx) => {
    const weeks = await tx.select({ id: levav28Weeks.id, setting: levav28Weeks.setting }).from(levav28Weeks)
      .where(and(eq(levav28Weeks.userId, userId), eq(levav28Weeks.source, 'generated'), exceptWeekId ? ne(levav28Weeks.id, exceptWeekId) : undefined))
      .orderBy(desc(levav28Weeks.createdAt)).limit(RECENT_WEEKS);
    if (!weeks.length) return { kpis: [], titles: [] };
    const days = await tx.select({ kpi: sql<string>`${levav28WeekDays.content}->>'kpi'` }).from(levav28WeekDays)
      .where(inArray(levav28WeekDays.weekId, weeks.map((w) => w.id)));
    return { kpis: days.map((d) => d.kpi), titles: weeks.map((w) => storedSettingSchema.parse(w.setting).title) };
  });
}
/** Two weeks use 10 situations, so even a newcomer, who can meet 17, always has fresh ones to draw. */
const RECENT_WEEKS = 2;

/** Asked before any AI call, so nothing is sent or paid for when the week could not be saved. */
export const atWeekCap = (db: Db, userId: string) => withVerifiedUser(db, userId, (tx) => weekCapReached(tx, userId));

/** Saves a week. False when the person has already set up WEEKS_PER_DAY; the lock makes the check exact. */
export async function saveWeek(db: Db, userId: string, week: NewWeek): Promise<boolean> {
  return withVerifiedUser(db, userId, async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`levav28-week:${userId}`}))`);
    if (await weekCapReached(tx, userId)) return false;
    if (week.source === 'scripted' && week.confirmedLevel) await tx.insert(levav28LevelConfirmations).values({ userId, level: week.confirmedLevel });
    await tx.insert(levav28Weeks).values({ userId, ...week });
    return true;
  });
}

/** The day to write next, or null when a day is still unanswered or the week is finished. */
export function nextDay(week: StoredWeek): number | null {
  if (week.days.some((d) => d.answer === null) || week.days.length >= WEEK_DAYS) return null;
  return week.days.length + 1;
}

export function earlierDays(week: StoredWeek): EarlierDay[] {
  return week.days.map((d) => ({
    day: d.day,
    stimulus: d.content.stimulus,
    chosen: d.content.options.find((o) => o.id === d.answer)?.text ?? '',
  }));
}

/**
 * Saves a day once. If two requests race, the first day stands and the second is dropped. False, with
 * nothing saved, when this would start a second AI-written week inside PERSONAL_WEEK_DAYS.
 */
export async function saveDay(db: Db, userId: string, weekId: string, day: number, content: DayContent): Promise<boolean> {
  return withVerifiedUser(db, userId, async (tx) => {
    if (content.writtenBy) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`levav28-week:${userId}`}))`);
      if (!(await mayWrite(tx, userId, weekId))) return false;
    }
    await tx.insert(levav28WeekDays).values({ weekId, userId, day, content }).onConflictDoNothing();
    return true;
  });
}

export type AnswerOutcome = 'saved' | 'not_found' | 'already_answered';

/** Records the one answer to an open day. The outcome comes from the stored rubric, never the request. */
export async function saveAnswer(db: Db, userId: string, weekId: string, day: number, optionId: string): Promise<AnswerOutcome> {
  return withVerifiedUser(db, userId, async (tx) => {
    const week = await load(tx, userId, weekId);
    const option = week?.days.find((d) => d.day === day)?.content.options.find((o) => o.id === optionId);
    if (!option) return 'not_found';
    const saved = await tx.insert(levav28WeekAnswers)
      .values({ weekId, userId, day, optionId, outcome: option.outcome })
      .onConflictDoNothing()
      .returning({ id: levav28WeekAnswers.id });
    return saved.length ? 'saved' : 'already_answered';
  });
}

/**
 * The only shape a route may return. Outcome, KPI and dimensions stay on the
 * server, and feedback appears only for the response the person chose (L28-004).
 */
export function weekView(week: StoredWeek, coach: CoachTurn[] = []) {
  return {
    id: week.id,
    source: week.source,
    roleTitle: week.setting.roleTitle,
    title: week.setting.title,
    context: week.setting.context,
    people: week.setting.people.map(({ name, role }) => ({ name, role })),
    totalDays: WEEK_DAYS,
    finished: week.days.length === WEEK_DAYS && week.days.every((d) => d.answer !== null),
    days: week.days.map(({ day, content, answer }) => ({
      day,
      /** A ready-made day standing in for one that could not be written. */
      standIn: week.source === 'generated' && content.writtenBy === null,
      from: { name: content.from.name, role: content.from.role },
      stimulus: content.stimulus,
      options: content.options.map(({ id, text }) => ({ id, text })),
      answer: answer === null ? null : { optionId: answer, feedback: content.options.find((o) => o.id === answer)?.feedback ?? '' },
      coach: coachView(coach, day),
    })),
  };
}
