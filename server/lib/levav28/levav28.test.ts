import { describe, expect, it } from 'vitest';
import { LEVELS, LevelNotConfirmedError, PACK_FOR_LEVEL, packForLevel, HEAD_LEVELS, LEVEL_TRACK } from './model.js';
import { PACKS } from './packs.js';
import { parsePack, playerEvent, playerFeedback, scorePractice, type Pack } from './scenario.js';

const sampleEvent = (overrides: Partial<Pack['events'][number]> = {}) => ({
  id: 'e1',
  day: 1,
  from: 'boss',
  stimulus: 'Please reconcile the account before the review this afternoon.',
  kpi: 'k1',
  dimensions: ['critical_thinking' as const],
  options: [
    { id: 'good_option', text: 'Trace each line and post the cause.', outcome: 'sound' as const, feedback: 'Tracing finds the cause.' },
    { id: 'bad_option', text: 'Force the balance to match.', outcome: 'unsound' as const, feedback: 'Forcing hides the cause.' },
    { id: 'weak_option', text: 'Ask for help before tracing.', outcome: 'partial' as const, feedback: 'Tracing first would be faster.' },
  ],
  ...overrides,
});

const samplePack = (events: Array<ReturnType<typeof sampleEvent>>, extra: Record<string, unknown> = {}) => ({
  id: 'accountant.staff.v1',
  version: 1,
  track: 'accountant',
  levels: ['staff_accountant'],
  title: 'A test pack',
  context: 'A test context long enough to be accepted by the schema.',
  personas: [
    { id: 'boss', name: 'Boss', role: 'Manager', relationship: 'superior' },
    { id: 'peer', name: 'Peer', role: 'Colleague', relationship: 'peer' },
  ],
  kpis: [
    { id: 'k1', label: 'Measure one', description: 'The first measure of the test pack.' },
    { id: 'k2', label: 'Measure two', description: 'The second measure of the test pack.' },
  ],
  events: [...events, ...Array.from({ length: 5 - events.length }, (_, i) => sampleEvent({ id: `pad${i}`, day: 2, kpi: 'k2' }))],
  ...extra,
});

describe('Levav 28 level model', () => {
  it('maps every level to a track and a pack', () => {
    for (const level of LEVELS) {
      expect(PACK_FOR_LEVEL[level]).toBeDefined();
      expect(['accountant', 'stores']).toContain(LEVEL_TRACK[level]);
    }
  });

  it('gives a department head the head pack, not the staff pack', () => {
    expect(packForLevel('accounting_manager', true)).toBe('accountant.head.v1');
    expect(packForLevel('stores_manager', true)).toBe('stores.head.v1');
    expect(HEAD_LEVELS.has('accounting_manager')).toBe(true);
    expect(HEAD_LEVELS.has('senior_accountant')).toBe(false);
  });

  it('refuses to choose a scenario for an unconfirmed level', () => {
    expect(() => packForLevel('accounting_manager', false)).toThrow(LevelNotConfirmedError);
  });
});

describe('Levav 28 authored packs', () => {
  it('loads every pack, each with five events', () => {
    for (const pack of Object.values(PACKS)) expect(pack.events).toHaveLength(5);
  });

  it('gives every event at least one sound and one unsound option', () => {
    for (const pack of Object.values(PACKS)) {
      for (const event of pack.events) {
        const outcomes = event.options.map((o) => o.outcome);
        expect(outcomes, `${pack.id}/${event.id}`).toContain('sound');
        expect(outcomes, `${pack.id}/${event.id}`).toContain('unsound');
      }
    }
  });

  it('never gives a department head an instruction from a superior', () => {
    for (const pack of Object.values(PACKS)) {
      if (!pack.levels.some((level) => HEAD_LEVELS.has(level))) continue;
      const superiors = pack.personas.filter((p) => p.relationship === 'superior').map((p) => p.id);
      expect(superiors, pack.id).toEqual([]);
      for (const event of pack.events) expect(superiors, `${pack.id}/${event.id}`).not.toContain(event.from);
    }
  });

  it('keeps every level on the pack that matches its track', () => {
    for (const pack of Object.values(PACKS)) {
      for (const level of pack.levels) expect(LEVEL_TRACK[level]).toBe(pack.track);
    }
  });
});

describe('player view and feedback', () => {
  it('never shows the hidden outcome, KPI or dimensions', () => {
    for (const pack of Object.values(PACKS)) {
      for (const event of pack.events) {
        const view = playerEvent(pack, event.id);
        const text = JSON.stringify(view);
        expect(text).not.toMatch(/"outcome"|"kpi"|"dimensions"|"sound"|"unsound"/);
        for (const option of event.options) expect(text).not.toContain(`"${option.outcome}"`);
      }
    }
  });

  it('returns feedback without naming an outcome', () => {
    const pack = PACKS['accountant.staff.v1'];
    const result = scorePractice(pack, [{ eventId: 'bank_rec', optionId: 'adjust_to_statement' }]);
    const feedback = JSON.stringify(playerFeedback(result));
    expect(feedback).not.toMatch(/sound|partial|unsound|kpi/i);
    expect(feedback).toContain('hides the cause');
  });
});

describe('practice scoring', () => {
  it('scores answers and reports the events left unanswered', () => {
    const pack = PACKS['stores.staff.v1'];
    const result = scorePractice(pack, [{ eventId: 'count_gap', optionId: 'recount_and_trace' }]);
    expect(result.mode).toBe('practice');
    expect(result.scored).toHaveLength(1);
    expect(result.scored[0]!.outcome).toBe('sound');
    expect(result.unanswered).toEqual(['short_delivery', 'expired_stock', 'absence_receiving', 'cement_order']);
  });

  it('counts outcomes by KPI for internal review', () => {
    const pack = PACKS['accountant.head.v1'];
    const result = scorePractice(pack, [
      { eventId: 'open_item', optionId: 'sign_off_now' },
      { eventId: 'defer_write_off', optionId: 'refuse_and_explain' },
    ]);
    expect(result.byKpi.sign_off_control).toEqual({ sound: 0, partial: 0, unsound: 1 });
    expect(result.byKpi.integrity_reporting).toEqual({ sound: 1, partial: 0, unsound: 0 });
  });

  it('refuses a repeated answer rather than guessing', () => {
    const pack = PACKS['stores.staff.v1'];
    expect(() => scorePractice(pack, [
      { eventId: 'count_gap', optionId: 'recount_and_trace' },
      { eventId: 'count_gap', optionId: 'adjust_to_count' },
    ])).toThrow(/twice/);
  });

  it('refuses an unknown option', () => {
    expect(() => scorePractice(PACKS['stores.staff.v1'], [{ eventId: 'count_gap', optionId: 'nope' }])).toThrow(/unknown answer/);
  });
});

describe('pack validation', () => {
  it('accepts a well-formed pack', () => {
    expect(() => parsePack(samplePack([sampleEvent()]))).not.toThrow();
  });

  it('refuses a head pack that gives a superior an instruction', () => {
    const headPack = samplePack([sampleEvent()], { id: 'accountant.head.v1', levels: ['accounting_manager'] });
    expect(() => parsePack(headPack)).toThrow(/superior/);
  });

  it('refuses an event with no sound option', () => {
    const noSound = sampleEvent({
      options: [
        { id: 'bad_option', text: 'Force the balance to match.', outcome: 'unsound', feedback: 'Forcing hides the cause.' },
        { id: 'weak_option', text: 'Ask for help before tracing.', outcome: 'partial', feedback: 'Tracing first would be faster.' },
        { id: 'other_bad', text: 'Do nothing and wait.', outcome: 'unsound', feedback: 'Waiting leaves the gap open.' },
      ],
    });
    expect(() => parsePack(samplePack([noSound]))).toThrow(/no sound option/);
  });

  it('refuses a KPI that no event measures', () => {
    expect(() => parsePack(samplePack([sampleEvent()], {
      kpis: [
        { id: 'k1', label: 'Measure one', description: 'The first measure of the test pack.' },
        { id: 'k2', label: 'Measure two', description: 'The second measure of the test pack.' },
        { id: 'k3', label: 'Measure three', description: 'A measure that no event uses at all.' },
      ],
    }))).toThrow(/k3 is not measured/);
  });

  it('refuses a level from the wrong track', () => {
    expect(() => parsePack(samplePack([sampleEvent()], { track: 'stores' }))).toThrow(/not on the stores track/);
  });
});
