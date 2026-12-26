// Saves one answered Levav 28 day as an append-only practice attempt. An
// attempt is practice only: it is never evidence, and saving it changes no
// readiness, WRI snapshot or domain event (PDR-0023, L28-003).
import { z } from 'zod';
import type { db as connectedDb } from '../../../db/connection.js';
import { levav28Attempts, levav28LevelConfirmations } from '../../../db/schema.js';
import { LEVELS, type Level } from './model.js';
import type { DayLogEntry } from './day.js';
import { withVerifiedUser } from './session.js';

type Db = typeof connectedDb;
export type AttemptRow = typeof levav28Attempts.$inferInsert;

export class AttemptDayAlreadyRecordedError extends Error {
  constructor(attemptId: string, day: number) {
    super(`day ${day} of attempt ${attemptId} is already recorded`);
    this.name = 'AttemptDayAlreadyRecordedError';
  }
}

/**
 * Records that the person confirmed their own level (PDR-0016). Insert-only. An attempt can only
 * be saved against a confirmation for the same person and level.
 */
export async function confirmLevel(db: Db, userId: string, level: Level): Promise<string> {
  const id = z.string().uuid().parse(userId);
  const checked = z.enum(LEVELS).parse(level);
  const [row] = await withVerifiedUser(db, id, (tx) =>
    tx.insert(levav28LevelConfirmations).values({ userId: id, level: checked }).returning({ id: levav28LevelConfirmations.id }),
  );
  if (!row) throw new Error('level confirmation was not recorded');
  return row.id;
}

/** Maps a day's log entry to a row. Refuses an attempt id, user id or confirmation id that is not a UUID. */
export function toAttemptRow(userId: string, confirmationId: string, log: DayLogEntry): AttemptRow {
  return {
    attemptId: z.string().uuid().parse(log.attemptId),
    userId: z.string().uuid().parse(userId),
    confirmationId: z.string().uuid().parse(confirmationId),
    mode: 'practice',
    packId: log.packId,
    level: log.level,
    day: z.number().int().min(1).max(5).parse(log.day),
    eventId: log.eventId,
    optionId: log.optionId,
    kpi: log.kpi,
    outcome: log.outcome,
    dimensions: log.dimensions,
    runnerVersion: log.runnerVersion,
    followUps: log.followUps,
    recordedAt: new Date(log.recordedAt),
  };
}

function isUniqueViolation(error: unknown): boolean {
  let current: unknown = error;
  // Drizzle may wrap the driver error; the Postgres code sits on the cause.
  for (let depth = 0; depth < 3 && current; depth += 1) {
    if ((current as { code?: string }).code === '23505') return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}

/**
 * Appends one answered day. A repeat of the same day in the same attempt is
 * refused by the database, not overwritten.
 */
export async function saveAttemptDay(db: Db, userId: string, confirmationId: string, log: DayLogEntry): Promise<void> {
  const row = toAttemptRow(userId, confirmationId, log);
  try {
    await withVerifiedUser(db, userId, (tx) => tx.insert(levav28Attempts).values(row));
  } catch (error) {
    if (isUniqueViolation(error)) throw new AttemptDayAlreadyRecordedError(row.attemptId, row.day);
    throw error;
  }
}
