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
    const cleaner = person({ headline: 'Cleaner', skills: ['Payroll'], experience: [{ title: 'Cleaner', description: 'I have no experience with Sage', startYear: 2015, endYear: 2020, isCurrent: false }] });
    expect(talentFit(needs, cleaner, 2027)).toBeNull();
  });
  const one = (words: string): Needs => ({ titles: [], needs: [{ words, also: [], must: true }], years: null, level: null, province: null });
  const does = (description: string) => person({ headline: null, skills: [], experience: [{ title: 'Worker', description, startYear: 2020, endYear: null, isCurrent: true }] });
  it.each([['Sage', "I haven't used Sage"], ['Sage', "Our office didn't use Sage"], ['Sage', 'No Sage'], ['Sage', 'No Sage experience'], ['Sage', 'Without Sage'], ['Sage', 'No licence, no Sage'], ['Sage', 'Sage: no experience'], ['Sage', 'I have zero Sage experience'], ['Sage', 'Sage experience: none'], ['Sage', 'I know nothing about Sage'], ['ACCA', 'I failed ACCA'], ['ACCA', 'ACCA (not completed)'],
    ['living', 'I am living with HIV.'], ['children', 'I am a married mother with two children.'], ['children under five', 'As a mother of children under five I am patient'], ['two children', 'I have been blessed with two children'], ['Seventh Day', 'Seventh Day Adventist member'], ['sickle cell', 'Sickle cell warrior'], ['breastfeeding', 'Currently breastfeeding'], ['ARVs daily', 'I take ARVs daily']])('does not take %s from "%s"', (need, text) => expect(talentFit(one(need), does(text), 2027)).toBeNull());
  it.each(['I am yet to use Sage', 'I want to learn Sage', 'I am learning Sage', 'Need training in Sage', 'Little knowledge of Sage, unfamiliar with Pastel', 'Our accountant used Sage', 'My manager used Sage and I filed papers', 'Sage - beginner, never used', 'Sage is something I have not used', 'I did not use Excel, Pastel or Sage', 'I have never worked with computers, Sage or Excel'])('shows "%s" as something to ask about, never as proof', (text) => {
    expect(talentFit(one('Sage'), does(text), 2027)).toMatchObject({ fit: 'possible', met: [], unsure: [{ need: 'Sage', says: text }], missing: [] });
  });
  it.each(['ACCA student', 'Currently studying ACCA', 'Enrolled in ACCA', 'Will start ACCA in 2027', 'Waiting for ACCA results', 'Attempted ACCA', 'ACCA part 1 only', 'Seeking ACCA', 'Hardly any ACCA', 'Minimal ACCA knowledge', 'Observed colleagues do ACCA work'])('does not count "%s" as holding it', (text) => {
    expect(talentFit(one('ACCA'), does(text), 2027)).toMatchObject({ fit: 'possible', met: [], unsure: [{ need: 'ACCA', says: text }] });
  });
  it.each(['As a mother and child health nurse I ran clinics.', 'I take medication orders from doctors.', 'Sickle cell patient care for 5 years.', 'I use insulin pumps with patients.', 'Being the parent liaison officer I met families.', 'As a parent teacher association chair I led meetings.'])('keeps the work in "%s"', (text) => {
    const words = text.split(' ').slice(-2).join(' ').replace('.', '');
    expect(talentFit(one(words), does(text), 2027)).toMatchObject({ fit: 'strong', met: [{ need: words, says: text }] });
  });
  it('prefers a plain answer over a doubtful one', () => expect(talentFit(one('Sage'), does('I want to learn Sage Payroll. Posted invoices in Sage.'), 2027)).toMatchObject({ fit: 'strong', unsure: [] }));
  it.each([['forklift', 'Operated a forklift without supervision'], ['forklift', 'Drove a forklift for 9 years with no accidents'], ['payroll', 'Handled not only payroll but all VAT returns'], ['Sage', 'Payroll, VAT returns, no errors in audits, Sage'], ['salary', 'Paid salaries'], ['Sage', 'Never missed a deadline using Sage'], ['Sage', 'I was able to use Sage daily'], ['Sage', 'Assisted my supervisor with Sage'], ['Sage', 'I taught my colleagues Sage'], ['forklift', 'Ran forklift and met customer needs'], ['forklift', 'Interested, hardworking forklift operator'], ['forklift', 'Forklift licence, no criminal record'], ['forklift', 'Forklift - not just warehouse but yard work'], ['shop keeper', 'Shopkeeper in Kabwata']])('finds %s in "%s"', (need, text) => expect(talentFit(one(need), does(text), 2027)).toMatchObject({ fit: 'strong', met: [{ need, says: text }] }));
  it('does not mistake a helper, a trainee or a hope for the title', () => {
    const title = (titles: string[], held: string, headline: string | null = null) => talentFit({ titles, needs: [], years: null, level: null, province: null }, person({ headline, skills: [], experience: [{ title: held, description: null, startYear: 2020, endYear: null, isCurrent: true }] }), 2027);
    for (const [want, held] of [['Accountant', 'Assistant to the Accountant'], ['Manager', 'Assistant Manager'], ['Accountant', 'Accountant Trainee'], ['Accountant', 'Secretary to the Accountant'], ['Nurse', 'Student nurse'], ['Doctor', "Doctor's receptionist"], ['Nurse', 'Nurse aide'], ['Engineer', 'Engineer office cleaner'], ['Electrician', 'Electrician mate']] as const) expect(title([want], held)).toBeNull();
    expect(title(['Electrician'], 'Cleaner', 'Aspiring electrician')).toBeNull();
    for (const [want, held] of [['Personal Assistant', 'Personal Assistant to the CEO'], ['Driver', 'Driver to the Managing Director'], ['Secretary', 'Secretary to the Board'], ['Nurse', 'Nurse, open to relocation'], ['Accountant', 'Accountant and ACCA student'], ['Teacher', 'Graduate teacher'], ['Teacher', 'Teacher Computer Studies'], ['Accounts Clerk', 'Accounts Clerk Grade 2'], ['Head of Finance', 'Head of Finance'], ['Operator', 'Driver/Operator'], ['Manager', 'Manager Stores'], ['Manager', 'Manager Human Resources']] as const) expect(title([want], held)?.fit, held).toBe('strong');
    expect(title(['Accounts Assistant'], 'Accounts Assistant')?.fit).toBe('strong');
    expect(title(['Accountant'], 'Senior Accountant')?.fit).toBe('strong');
  });
  it('counts years of this work only, and notices a very different level', () => {
    const job = (title: string, startYear: number, endYear: number) => ({ title, description: null, startYear, endYear, isCurrent: false });
    const list: Needs = { titles: ['Accountant'], needs: [], years: 5, level: 'executive', province: null };
    expect(talentFit(list, person({ headline: null, seniority: 'entry', experience: [job('Farm worker', 2010, 2020), job('Accountant', 2025, 2026)] }), 2027)).toMatchObject({ fit: 'possible', years: 1, otherLevel: 'entry' });
    expect(talentFit({ ...list, years: null }, person({ seniority: 'entry', experience: [job('Accountant', 2025, 2026)] }), 2027)?.fit).toBe('possible');
  });
  it('always shows the answer inside a long sentence', () => {
    const long = `${'Prepared reports and checked figures for the branch office and '.repeat(4)}ran payroll for sixty staff each month with the finance manager`;
    const says = talentFit(one('payroll'), does(long), 2027)!.met[0]!.says;
    expect(says).toContain('payroll'); expect(says.length).toBeLessThan(150);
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
    expect(checkedNeeds(reply, brief).needs).toEqual({ titles: ['bookkeeper'], years: 2, level: null, province: 'Copperbelt', needs: [{ words: 'bank reconciliations', also: ['Bank recon'], must: true }, { words: 'Payroll', also: [], must: false }] });
    expect(checkedNeeds({ ...reply, years: 9 }, brief).needs.years).toBeNull();
    expect(checkedNeeds({ ...reply, needs: [{ words: 'children', also: [], must: true }, { words: 'care for children', also: [], must: true }] }, 'Nanny to care for children')).toMatchObject({ unused: ['children'], needs: { needs: [{ words: 'care for children' }] } });
  });
});
