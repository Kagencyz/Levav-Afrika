import { describe, expect, it } from 'vitest';
import { LevelNotConfirmedError } from './model.js';
import { PACKS } from './packs.js';
import { answerAnchorDay, openAnchorDay, personView, RUNNER_VERSION } from './day.js';

const staff = PACKS['accountant.staff.v1'];
const at = new Date('2026-12-21T08:00:00.000Z');

describe('opening an anchor day', () => {
  it('shows the scripted event with no outcome, KPI or dimensions', () => {
    const event = openAnchorDay(staff, 'staff_accountant', true, 1);
    expect(Object.keys(event).sort()).toEqual(['day', 'from', 'id', 'options', 'stimulus']);
    expect(event.options.every((o) => Object.keys(o).sort().join() === 'id,text')).toBe(true);
    expect(event.day).toBe(1);
  });

  it('refuses an unconfirmed level, so no pack is guessed', () => {
    expect(() => openAnchorDay(staff, 'staff_accountant', false, 1)).toThrow(LevelNotConfirmedError);
  });

  it('refuses a level that belongs to another pack', () => {
    expect(() => openAnchorDay(staff, 'accounting_manager', true, 1)).toThrow(/does not belong to pack/);
  });

  it('refuses a day with no scripted event', () => {
    expect(() => openAnchorDay(staff, 'staff_accountant', true, 0)).toThrow(/exactly one event/);
  });
});

describe('answering an anchor day', () => {
  it('scores a sound choice, returns behaviour feedback and logs the score for review', () => {
    const { feedback, log } = answerAnchorDay({
      pack: staff,
      level: 'staff_accountant',
      levelConfirmed: true,
      day: 1,
      attemptId: 'attempt-1',
      optionId: 'trace_and_post',
      recordedAt: at,
    });
    expect(feedback).toBe(
      'Tracing every line finds the cause, and posting it with a note leaves an audit trail.',
    );
    expect(log).toEqual({
      runnerVersion: RUNNER_VERSION,
      attemptId: 'attempt-1',
      packId: 'accountant.staff.v1',
      level: 'staff_accountant',
      day: 1,
      eventId: 'bank_rec',
      kpi: 'bank_reconciliation',
      optionId: 'trace_and_post',
      outcome: 'sound',
      dimensions: ['critical_thinking', 'reliability_execution'],
      followUps: 'not_configured',
      recordedAt: '2026-12-21T08:00:00.000Z',
    });
  });

  it('never returns the score to the person: the person view is feedback only', () => {
    const result = answerAnchorDay({
      pack: staff,
      level: 'staff_accountant',
      levelConfirmed: true,
      day: 1,
      attemptId: 'a',
      optionId: 'adjust_to_statement',
      recordedAt: at,
    });
    const view = personView(result);
    expect(view).toEqual({ feedback: result.feedback });
    expect(JSON.stringify(view)).not.toMatch(/outcome|kpi|dimensions|unsound|partial/);
  });

  it('refuses an option that is not on the day\'s event', () => {
    expect(() =>
      answerAnchorDay({
        pack: staff,
        level: 'staff_accountant',
        levelConfirmed: true,
        day: 1,
        attemptId: 'a',
        optionId: 'replan_and_tell',
        recordedAt: at,
      }),
    ).toThrow(/unknown answer/);
  });

  it('refuses an answer from an unconfirmed level', () => {
    expect(() =>
      answerAnchorDay({
        pack: staff,
        level: 'staff_accountant',
        levelConfirmed: false,
        day: 1,
        attemptId: 'a',
        optionId: 'trace_and_post',
        recordedAt: at,
      }),
    ).toThrow(LevelNotConfirmedError);
  });

  it('runs all five days of the staff pack, one log entry per day', () => {
    const logs = [1, 2, 3, 4, 5].map((day) => {
      const event = openAnchorDay(staff, 'senior_accountant', true, day);
      const sound = staff.events.find((e) => e.id === event.id)!.options.find((o) => o.outcome === 'sound')!;
      return answerAnchorDay({
        pack: staff,
        level: 'senior_accountant',
        levelConfirmed: true,
        day,
        attemptId: 'full-week',
        optionId: sound.id,
        recordedAt: at,
      }).log;
    });
    expect(logs.map((l) => l.day)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(logs.map((l) => l.eventId)).size).toBe(5);
    expect(logs.every((l) => l.outcome === 'sound' && l.followUps === 'not_configured')).toBe(true);
  });
});
