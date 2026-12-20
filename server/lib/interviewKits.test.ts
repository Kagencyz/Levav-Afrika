import { describe, expect, it } from 'vitest';
import { PACKS } from './levav28/packs';
import { kitForJob } from './interviewKits';

describe('interview kits', () => {
  it('covers every KPI of the staff pack for an entry-level accounting job', () => {
    const kit = kitForJob('accounting-finance', 'entry');
    expect(kit?.packId).toBe('accountant.staff.v1');
    const kpis = new Set(kit?.questions.map((q) => q.kpi));
    for (const kpi of PACKS['accountant.staff.v1'].kpis) expect(kpis.has(kpi.id), kpi.id).toBe(true);
  });

  it('uses the head pack for lead and executive accounting roles', () => {
    expect(kitForJob('accounting-finance', 'lead')?.packId).toBe('accountant.head.v1');
    expect(kitForJob('accounting-finance', 'executive')?.packId).toBe('accountant.head.v1');
    const kpis = new Set(kitForJob('accounting-finance', 'lead')?.questions.map((q) => q.kpi));
    for (const kpi of PACKS['accountant.head.v1'].kpis) expect(kpis.has(kpi.id), kpi.id).toBe(true);
  });

  it('gives two questions per KPI', () => {
    const kit = kitForJob('accounting-finance', 'mid');
    const counts = new Map<string, number>();
    for (const q of kit?.questions ?? []) counts.set(q.kpi, (counts.get(q.kpi) ?? 0) + 1);
    for (const count of counts.values()) expect(count).toBe(2);
  });

  it('returns no kit for a category without one, rather than a generic kit', () => {
    expect(kitForJob('logistics-transport', 'mid')).toBeNull();
    expect(kitForJob(null, 'mid')).toBeNull();
  });

  it('never leaks the scoring labels into interviewer text', () => {
    const text = JSON.stringify(kitForJob('accounting-finance', 'lead'));
    expect(text).not.toMatch(/\bunsound\b|\bpartial\b|\bsound\b/);
  });

  it('gives every question a listen-for cue', () => {
    for (const q of kitForJob('accounting-finance', 'entry')?.questions ?? []) expect(q.listenFor.length).toBeGreaterThan(10);
  });
});
