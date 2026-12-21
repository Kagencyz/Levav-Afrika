import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { RUNNER_VERSION, type DayLogEntry } from './day.js';
import { toAttemptRow } from './attempts.js';

const log = (overrides: Partial<DayLogEntry> = {}): DayLogEntry => ({
  runnerVersion: RUNNER_VERSION,
  attemptId: randomUUID(),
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
  ...overrides,
});

const CONFIRMATION = '9d3c2b1a-0f9e-4d8c-8b7a-6f5e4d3c2b1a';

describe('mapping a day to an attempt row', () => {
  it('stores practice mode and carries the log fields across unchanged', () => {
    const entry = log();
    const row = toAttemptRow('5b1e0f3a-7c2d-4e8a-9f10-1a2b3c4d5e6f', CONFIRMATION, entry);
    expect(row).toMatchObject({
      attemptId: entry.attemptId,
      userId: '5b1e0f3a-7c2d-4e8a-9f10-1a2b3c4d5e6f',
      confirmationId: CONFIRMATION,
      mode: 'practice',
      packId: 'accountant.staff.v1',
      level: 'staff_accountant',
      day: 1,
      eventId: 'bank_rec',
      optionId: 'trace_and_post',
      kpi: 'bank_reconciliation',
      outcome: 'sound',
      dimensions: ['critical_thinking', 'reliability_execution'],
      followUps: 'not_configured',
    });
    expect(row.recordedAt).toEqual(new Date('2026-12-21T08:00:00.000Z'));
  });

  it('refuses an attempt id that is not a UUID', () => {
    expect(() => toAttemptRow(randomUUID(), CONFIRMATION, log({ attemptId: 'demo-1' }))).toThrow();
  });

  it('refuses a day outside 1 to 5 before it reaches the database', () => {
    expect(() => toAttemptRow(randomUUID(), CONFIRMATION, log({ day: 6 }))).toThrow();
    expect(() => toAttemptRow(randomUUID(), CONFIRMATION, log({ day: 0 }))).toThrow();
  });

  it('refuses a user id that is not a UUID', () => {
    expect(() => toAttemptRow('not-a-uuid', CONFIRMATION, log())).toThrow();
  });
});

describe('refusing an attempt without a confirmed level', () => {
  it('refuses a confirmation id that is not a UUID', () => {
    expect(() => toAttemptRow(randomUUID(), 'none', log())).toThrow();
  });
});
