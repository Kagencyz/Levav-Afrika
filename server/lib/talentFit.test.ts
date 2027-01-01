import { describe, expect, it } from 'vitest';
import { checkedNeeds } from './ai/readBrief.js';
import { talentFit, yearsWorked, type FitProfile, type Needs } from './talentFit.js';

const needs: Needs = {
  titles: ['Bookkeeper', 'Accounts Clerk', 'Accounts Assistant'], years: 2, level: null, province: 'Copperbelt',
  needs: [{ words: 'bank reconciliations', also: ['bank recon', 'reconcile bank statements'], must: true }, { words: 'Sage', also: ['Sage 50', 'Pastel'], must: true }, { words: 'Payroll', also: ['salaries'], must: false }],
};
const person = (over: Partial<FitProfile> = {}): FitProfile => ({
  headline: 'Accounts clerk', bio: null, skills: ['Pastel', 'Filing'], languages: ['English'], seniority: 'mid', province: 'Lusaka',
  experience: [{ title: 'Accounts Clerks', description: 'I reconcile bank statements every week. Served customers.', startYear: 2021, endYear: null, isCurrent: true }], education: [], ...over,
});

describe('who fits what an employer needs', () => {
  it('shows the person’s own words for each need, and what was not found', () => {
    expect(talentFit(needs, person(), 2027)).toMatchObject({
      fit: 'strong', years: 6, elsewhere: 'Lusaka', missing: ['Payroll'],
      met: [{ need: 'Bookkeeper', says: 'Accounts Clerks' }, { need: 'bank reconciliations', says: 'I reconcile bank statements every week.' }, { need: 'Sage', says: 'Pastel' }],
    });
  });
  it('is not strong without a must, or without the years', () => {
    expect(talentFit(needs, person({ skills: [] }), 2027)).toMatchObject({ fit: 'possible', missing: ['Sage', 'Payroll'] });
    expect(talentFit(needs, person({ experience: [{ title: 'Accounts Clerk', description: 'bank reconciliations', startYear: 2026, endYear: null, isCurrent: true }] }), 2027)).toMatchObject({ fit: 'possible', years: 1 });
  });
  it('leaves out someone who shares one small thing, or says they lack it', () => {
    const cleaner = person({ headline: 'Cleaner', skills: ['Payroll'], experience: [{ title: 'Cleaner', description: 'I have no experience with Sage or bank reconciliations', startYear: 2015, endYear: 2020, isCurrent: false }] });
    expect(talentFit(needs, cleaner, 2027)).toBeNull();
  });
  it('matches whole words only', () => {
    const only = (words: string): Needs => ({ titles: [], needs: [{ words, also: [], must: true }], years: null, level: null, province: null });
    expect(talentFit(only('car'), person({ headline: 'Care worker', skills: ['Carpentry'] }), 2027)).toBeNull();
    expect(talentFit(only('English'), person(), 2027)?.met).toEqual([{ need: 'English', says: 'English' }]);
  });
  it('does not count two jobs in the same years twice', () => {
    const job = (startYear: number, endYear: number | null, isCurrent = false) => ({ title: 'x', description: null, startYear, endYear, isCurrent });
    expect(yearsWorked([job(2018, 2022), job(2020, 2023), job(2025, null, true)], 2027)).toBe(7);
    expect(yearsWorked([], 2027)).toBe(0);
  });
});

describe('what AI read from a description', () => {
  const brief = 'Bookkeeper in Ndola who can do bank reconciliations. At least two years. Payroll would help.';
  const reply = { titles: ['Bookkeeper', 'bookkeeper', 'Young Lady Bookkeeper, female'], years: 2, level: 'boss', province: 'Copperbelt', needs: [
    { words: 'bank reconciliations', also: ['bank recon', 'Bank recon', 'female'], must: true }, { words: 'ACCA', also: [], must: true }, { words: 'Payroll', also: [], must: false }, { words: 'payroll', also: [], must: true },
  ] };
  it('keeps only needs the employer wrote, and only fair words', () => {
    expect(checkedNeeds(reply, brief)).toEqual({ titles: ['bookkeeper'], years: 2, level: null, province: 'Copperbelt', needs: [{ words: 'bank reconciliations', also: ['Bank recon'], must: true }, { words: 'Payroll', also: [], must: false }] });
    expect(checkedNeeds({ ...reply, years: 9 }, brief).years).toBeNull();
  });
});
