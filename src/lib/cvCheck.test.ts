import { expect, it } from 'vitest';
import { checkRules, yearsClaims, yearsCovered } from './cvCheck';

const job = (startYear: number, endYear: number | null, isCurrent = false) => ({ id: 'a', title: 'Pastor', organisationName: 'Grace Chapel', startYear, endYear, isCurrent, description: null });
const degree = { id: 'e', institution: 'UNZA', qualification: 'Bachelor', fieldOfStudy: 'Development Studies', startYear: null, endYear: 2013 };

it('counts the years that the listed jobs show, once each', () => {
  expect(yearsCovered([job(2016, null, true), job(2018, 2020)], 2026)).toBe(11);
  expect(yearsCovered([job(2010, 2012), job(2020, 2021)], 2026)).toBe(5);
  expect(yearsCovered([], 2026)).toBe(0);
});
it('reads claims about the person\'s own work, and leaves every other year alone', () => {
  for (const said of ['senior engineer with 15 years of experience', '15+ years experience', 'I have worked for over 15 years', 'I have worked in banking for fifteen years', '15 years’ experience', 'experience of 15 years', '15 years software engineering experience', '15 yrs exp', 'fifteen (15) years of experience']) expect(yearsClaims(said).map((c) => c.claimed), said).toEqual([15]);
  expect(yearsClaims('Twenty-five years of experience')[0]?.claimed).toBe(25);
  for (const said of ['I am 25 years old', 'a 2 year course', 'a 3 years contract', 'since 2015', '4 years of study at UNZA', 'grade 5 class of 60']) expect(yearsClaims(said), said).toEqual([]);
  for (const said of ['Your bank has served Zambia for 50 years and I admire it.', 'You ask for 10 years of experience.', 'I want to join a company with 60 years of experience in farming', 'I have lived in Lusaka for 30 years.', 'I studied for 7 years at UNZA', 'I do not have 10 years of experience yet', 'Zambeef has fed Zambia for 30 years.', 'Zambeef has 30 years of experience in farming.', 'The role needs 10 years of experience and I am ready.', 'I admire Zambeef, which has served for 30 years.', 'My mentor has 20 years of experience.', 'With 60 years of experience, Zambeef leads farming.', 'I have worked with a farm that has 40 years of experience.', 'I see the advert asks for 10 years experience.', 'I admire how Zambeef has fed Zambia for 30 years.']) expect(yearsClaims(said, true), said).toEqual([]);
  expect(yearsClaims('Dear team,\nI have 15 years of experience in sales.', true)).toHaveLength(1);
  for (const said of ['With 15 years of experience, I am ready.', 'I have worked in sales for 15 years.', 'I bring over 15 years of sales experience.', 'I am an accountant with 15 years of experience.']) expect(yearsClaims(said, true), said).toHaveLength(1);
  for (const said of ['Taught by experts with 40 years of experience', 'Worked at a farm with 40 years of experience']) expect(yearsClaims(said), said).toEqual([]);
});
it('points out years that no job shows, and qualifications Levav has not seen', () => {
  const profile = { headline: null, summary: 'Senior engineer with 15 years of experience', experience: [job(2016, null, true)], education: [degree] };
  expect(checkRules(profile, undefined, 2026)).toEqual([{ rule: 'years', quote: '15 years', claimed: 15, covered: 11 }, { rule: 'proof', items: ['Bachelor, Development Studies (UNZA)'] }]);
  expect(checkRules({ ...profile, education: [{ ...degree, certificateSeenAt: '2026-12-27' }] }, undefined, 2026)).toHaveLength(1);
  expect(checkRules({ ...profile, summary: 'Pastor with 10 years of experience', education: [] }, undefined, 2026)).toEqual([]);
});
it('checks a letter only for what the letter says', () => {
  const profile = { summary: '15 years of experience', experience: [job(2016, null, true)], education: [degree] };
  expect(checkRules(profile, 'I keep stock and I am ready to start.', 2026)).toEqual([]);
  expect(checkRules(profile, 'I would love to work at UNZA.', 2026)).toEqual([]);
  expect(checkRules(profile, 'UNZA has a great study culture.', 2026)).toEqual([]);
  expect(checkRules(profile, 'I hold a Bachelor in Development Studies.', 2026)).toHaveLength(1);
  expect(checkRules(profile, 'I hold a Bachelor in Development Studies from UNZA.', 2026)).toEqual([{ rule: 'proof', items: ['Bachelor, Development Studies (UNZA)'] }]);
});
