// One Levav 28 anchor day: open the scripted event, then score the person's
// answer and write a log entry for review. Pure and deterministic: no database,
// no WRI, no AI. Follow-ups are AI-written and need a provider that is not
// configured yet, so a day records that explicitly and never invents one.
import { packForLevel, type Level, type PackId } from './model.js';
import { playerEvent, scorePractice, type Outcome, type Pack, type PlayerEvent } from './scenario.js';
import type { WriDimension } from '../wri/dimensions.js';

export const RUNNER_VERSION = 'week-runner.v1';

/** Follow-ups need an AI provider. Until one is configured, none are written. */
export type FollowUpStatus = 'not_configured';

/** Internal record for review. Holds the stored score; never sent to the person. */
export interface DayLogEntry {
  runnerVersion: string;
  attemptId: string;
  packId: PackId;
  level: Level;
  day: number;
  eventId: string;
  kpi: string;
  optionId: string;
  outcome: Outcome;
  dimensions: WriDimension[];
  followUps: FollowUpStatus;
  recordedAt: string;
}

export interface AnswerResult {
  /** The only part of the scoring the person sees: behaviour-naming feedback. */
  feedback: string;
  log: DayLogEntry;
}

/**
 * The only shape a route may return to the person. The score, KPI and dimensions
 * stay in the internal log, so a route that sends the whole result cannot leak the rubric.
 */
export function personView(result: AnswerResult): { feedback: string } {
  return { feedback: result.feedback };
}

interface LevelCheck {
  pack: Pack;
  level: Level;
  levelConfirmed: boolean;
}

/**
 * Confirms that the person's confirmed level belongs to this pack. A level is
 * never assumed, and a person is never given a pack for another track.
 */
function assertLevelInPack({ pack, level, levelConfirmed }: LevelCheck): PackId {
  const expected = packForLevel(level, levelConfirmed);
  if (expected !== pack.id || !pack.levels.includes(level)) {
    throw new Error(`level ${level} does not belong to pack ${pack.id}`);
  }
  return pack.id;
}

/** Opens the scripted anchor event for a day. The person sees nothing else. */
export function openAnchorDay(pack: Pack, level: Level, levelConfirmed: boolean, day: number): PlayerEvent {
  assertLevelInPack({ pack, level, levelConfirmed });
  const matches = pack.events.filter((event) => event.day === day);
  if (matches.length !== 1) throw new Error(`pack ${pack.id} must have exactly one event for day ${day}`);
  return playerEvent(pack, matches[0]!.id);
}

export interface AnswerInput extends LevelCheck {
  day: number;
  attemptId: string;
  optionId: string;
  recordedAt: Date;
}

/**
 * Scores the person's answer to a day's anchor event. Refuses an answer that
 * is not one of the event's options, so nothing is guessed.
 */
export function answerAnchorDay(input: AnswerInput): AnswerResult {
  const { pack, level, levelConfirmed, day, attemptId, optionId, recordedAt } = input;
  assertLevelInPack({ pack, level, levelConfirmed });
  const event = openAnchorDay(pack, level, levelConfirmed, day);

  const result = scorePractice(pack, [{ eventId: event.id, optionId }]);
  const row = result.scored[0];
  if (!row) throw new Error(`no score produced for ${event.id}`);

  return {
    feedback: row.feedback,
    log: {
      runnerVersion: RUNNER_VERSION,
      attemptId,
      packId: pack.id,
      level,
      day,
      eventId: row.eventId,
      kpi: row.kpi,
      optionId: row.optionId,
      outcome: row.outcome,
      dimensions: row.dimensions,
      followUps: 'not_configured',
      recordedAt: recordedAt.toISOString(),
    },
  };
}
