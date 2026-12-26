import { describe, expect, it } from 'vitest';
import { FRAMES, WEEK_DAYS } from './frames.js';
import { SENIORITIES } from './generate.js';
import { READY_DAYS, readyDay, readySetting } from './readyDays.js';

describe('ready-made days for any work', () => {
  it('always has a new situation for any day of any week, for any position', () => {
    expect(READY_DAYS.length).toBeGreaterThanOrEqual(2 * WEEK_DAYS);
    expect(new Set(READY_DAYS.map((day) => day.kpi)).size).toBe(READY_DAYS.length);
    for (const day of READY_DAYS) {
      const frame = FRAMES.find((f) => f.kpi === day.kpi);
      expect(frame, day.kpi).toBeDefined();
      expect([frame!.only, frame!.minDay], day.kpi).toEqual([undefined, undefined]);
    }
  });

  it.each(READY_DAYS.map((day) => [day.kpi, day] as const))('%s does not give the answer away by its length', (_, day) => {
    const { sound, partial, unsound } = Object.fromEntries(Object.entries(day.responses).map(([k, v]) => [k, v.length])) as Record<string, number>;
    expect(Math.max(sound!, partial!, unsound!)).toBeLessThanOrEqual(1.35 * Math.min(sound!, partial!, unsound!));
    expect(sound).toBeLessThanOrEqual(1.15 * Math.max(partial!, unsound!));
    expect(day.stimulus('Mrs Sakala').split(' ').length).toBeLessThanOrEqual(70);
  });

  it('runs a whole week without repeating, and prefers what the person has not met', () => {
    for (const seniority of SENIORITIES) {
      const setting = readySetting(seniority);
      if (seniority === 'heading') expect(setting.people.some((p) => p.relationship === 'superior')).toBe(false);
      const recent = READY_DAYS.slice(0, 5).map((day) => day.kpi);
      const seen: string[] = [];
      for (let day = 1; day <= WEEK_DAYS; day += 1) {
        const content = readyDay(setting, seen, recent);
        expect(content.writtenBy).toBeNull();
        expect(content.options.map((o) => o.outcome).sort()).toEqual(['partial', 'sound', 'unsound']);
        expect(recent).not.toContain(content.kpi);
        seen.push(content.kpi);
      }
      expect(new Set(seen).size).toBe(WEEK_DAYS);
    }
  });
});
