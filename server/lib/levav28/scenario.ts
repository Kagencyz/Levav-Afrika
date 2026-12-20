// Levav 28 scenario schema, validation, the player's view and practice scoring.
// Pure and deterministic. A scenario is versioned data (L28-007); a pack that
// breaks a rule below is refused before it can be used.
import { z } from 'zod';
import { WRI_DIMENSIONS, type WriDimension } from '../wri/dimensions.js';
import { HEAD_LEVELS, LEVELS, LEVEL_TRACK, PACK_IDS, type Level, type PackId } from './model.js';

export const OUTCOMES = ['sound', 'partial', 'unsound'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const RELATIONSHIPS = ['superior', 'peer', 'direct_report', 'client', 'supplier', 'auditor'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

const id = z.string().regex(/^[a-z0-9_]{2,60}$/, 'ids are lowercase letters, digits and underscores');

export const personaSchema = z.object({
  id,
  name: z.string().min(2).max(60),
  role: z.string().min(2).max(120),
  relationship: z.enum(RELATIONSHIPS),
});

export const optionSchema = z.object({
  id,
  text: z.string().min(5).max(400),
  outcome: z.enum(OUTCOMES),
  feedback: z.string().min(10).max(400),
});

export const eventSchema = z.object({
  id,
  day: z.number().int().min(1).max(5),
  from: id,
  stimulus: z.string().min(20).max(800),
  kpi: id,
  dimensions: z.array(z.enum(WRI_DIMENSIONS)).min(1).max(4),
  options: z.array(optionSchema).min(3).max(4),
});

export const kpiSchema = z.object({
  id,
  label: z.string().min(3).max(120),
  description: z.string().min(10).max(400),
});

export const packSchema = z.object({
  id: z.enum(PACK_IDS),
  version: z.literal(1),
  track: z.enum(['accountant', 'stores']),
  levels: z.array(z.enum(LEVELS)).min(1),
  title: z.string().min(5).max(120),
  context: z.string().min(20).max(800),
  personas: z.array(personaSchema).min(2),
  kpis: z.array(kpiSchema).min(2),
  events: z.array(eventSchema).length(5),
});

export type Persona = z.infer<typeof personaSchema>;
export type ScenarioOption = z.infer<typeof optionSchema>;
export type ScenarioEvent = z.infer<typeof eventSchema>;
export type Kpi = z.infer<typeof kpiSchema>;
export type Pack = z.infer<typeof packSchema>;

/**
 * Parses a pack and checks the cross-field rules. Throws with every problem
 * listed, so an authored pack is fixed in one pass.
 */
export function parsePack(input: unknown): Pack {
  const parsed = packSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(`Invalid Levav 28 pack: ${parsed.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
  }
  const pack = parsed.data;
  const problems = crossCheck(pack);
  if (problems.length) throw new Error(`Invalid Levav 28 pack ${pack.id}: ${problems.join('; ')}`);
  return pack;
}

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

function crossCheck(pack: Pack): string[] {
  const problems: string[] = [];
  const personaIds = new Map(pack.personas.map((p) => [p.id, p]));
  const kpiIds = new Set(pack.kpis.map((k) => k.id));

  for (const dup of duplicates(pack.personas.map((p) => p.id))) problems.push(`duplicate persona ${dup}`);
  for (const dup of duplicates(pack.kpis.map((k) => k.id))) problems.push(`duplicate kpi ${dup}`);
  for (const dup of duplicates(pack.events.map((e) => e.id))) problems.push(`duplicate event ${dup}`);

  // Every level in a pack belongs to its track, and a pack is all-head or all-staff.
  for (const level of pack.levels) {
    if (LEVEL_TRACK[level as Level] !== pack.track) problems.push(`level ${level} is not on the ${pack.track} track`);
  }
  const headFlags = new Set(pack.levels.map((level) => HEAD_LEVELS.has(level as Level)));
  if (headFlags.size > 1) problems.push('a pack mixes head and staff levels');
  const isHeadPack = pack.levels.some((level) => HEAD_LEVELS.has(level as Level));

  // L28-004 and the owner's rule: a department head is never told what to do by a superior.
  if (isHeadPack) {
    for (const persona of pack.personas) {
      if (persona.relationship === 'superior') problems.push(`head pack has superior persona ${persona.id}`);
    }
  }

  const used = new Set<string>();
  for (const event of pack.events) {
    if (!personaIds.has(event.from)) problems.push(`event ${event.id} is from unknown persona ${event.from}`);
    if (isHeadPack && personaIds.get(event.from)?.relationship === 'superior') {
      problems.push(`event ${event.id} gives a head an instruction from a superior`);
    }
    if (!kpiIds.has(event.kpi)) problems.push(`event ${event.id} uses unknown kpi ${event.kpi}`);
    used.add(event.kpi);
    for (const dup of duplicates(event.options.map((o) => o.id))) problems.push(`event ${event.id} repeats option ${dup}`);
    const outcomes = new Set(event.options.map((o) => o.outcome));
    if (!outcomes.has('sound')) problems.push(`event ${event.id} has no sound option`);
    if (!outcomes.has('unsound')) problems.push(`event ${event.id} has no unsound option`);
  }
  for (const kpi of pack.kpis) {
    if (!used.has(kpi.id)) problems.push(`kpi ${kpi.id} is not measured by any event`);
  }
  return problems;
}

export interface PlayerEvent {
  id: string;
  day: number;
  from: { name: string; role: string };
  stimulus: string;
  options: Array<{ id: string; text: string }>;
}

/**
 * What the person sees. Outcome, KPI and dimensions are never included, so
 * the hidden rubric cannot reach the screen (L28-004).
 */
export function playerEvent(pack: Pack, eventId: string): PlayerEvent {
  const event = pack.events.find((e) => e.id === eventId);
  const persona = event && pack.personas.find((p) => p.id === event.from);
  if (!event || !persona) throw new Error(`no event ${eventId} in ${pack.id}`);
  return {
    id: event.id,
    day: event.day,
    from: { name: persona.name, role: persona.role },
    stimulus: event.stimulus,
    options: event.options.map((o) => ({ id: o.id, text: o.text })),
  };
}

export interface PracticeAnswer {
  eventId: string;
  optionId: string;
}

export interface PracticeResult {
  packId: PackId;
  mode: 'practice';
  /** Answers that matched an event and option, in the pack's order. */
  scored: Array<{ eventId: string; optionId: string; kpi: string; outcome: Outcome; dimensions: WriDimension[]; feedback: string }>;
  /** Events the person has not answered yet. */
  unanswered: string[];
  /** Internal only: never rendered to the person. Used for coaching and review. */
  byKpi: Record<string, Record<Outcome, number>>;
}

/**
 * Scores a practice attempt. It writes no evidence and changes no WRI. A
 * repeated or unknown answer is refused, not guessed.
 */
export function scorePractice(pack: Pack, answers: PracticeAnswer[]): PracticeResult {
  const seen = new Set<string>();
  const scored: PracticeResult['scored'] = [];
  for (const answer of answers) {
    if (seen.has(answer.eventId)) throw new Error(`answered ${answer.eventId} twice`);
    seen.add(answer.eventId);
    const event = pack.events.find((e) => e.id === answer.eventId);
    const option = event?.options.find((o) => o.id === answer.optionId);
    if (!event || !option) throw new Error(`unknown answer ${answer.eventId}/${answer.optionId}`);
    scored.push({ eventId: event.id, optionId: option.id, kpi: event.kpi, outcome: option.outcome, dimensions: event.dimensions, feedback: option.feedback });
  }
  const order = new Map(pack.events.map((e, i) => [e.id, i]));
  scored.sort((a, b) => (order.get(a.eventId) ?? 0) - (order.get(b.eventId) ?? 0));

  const byKpi: PracticeResult['byKpi'] = {};
  for (const kpi of pack.kpis) byKpi[kpi.id] = { sound: 0, partial: 0, unsound: 0 };
  for (const row of scored) byKpi[row.kpi]![row.outcome] += 1;

  return {
    packId: pack.id,
    mode: 'practice',
    scored,
    unanswered: pack.events.filter((e) => !seen.has(e.id)).map((e) => e.id),
    byKpi,
  };
}

/** The coaching text a person may see after answering. It names no outcome and no KPI. */
export function playerFeedback(result: PracticeResult): Array<{ eventId: string; feedback: string }> {
  return result.scored.map((row) => ({ eventId: row.eventId, feedback: row.feedback }));
}
