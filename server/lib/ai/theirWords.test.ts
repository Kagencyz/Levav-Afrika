import { describe, expect, it } from 'vitest';
import { namesTheWork, rewordsJob, stem, summarises } from './theirWords.js';

const helper = 'i help the manager count stock every week and i help with training 2 new people';
describe('a job in better words', () => {
  it.each([
    [helper, 'Help the manager count stock every week\nHelp train 2 new people'],
    ['i do stock count every friday. i receive goods from suppliers and check with the invoice. trained 2 new guys', 'Count stock every Friday\nReceive goods from suppliers and check them with the invoice\nTrained 2 new people'],
    ['i do stock count every friday. trained 2 new guys', 'Trained 2 new staff\nDo a stock count every Friday'],
    ['I lead a team of 12 volunteers', 'Lead a team of 12 volunteers'],
    ['count stock and drive the truck', 'Count stock\nDrive the truck'], ['i help count stock and i train staff', 'Help count stock\nTrain staff'],
    ['Teach grade 5, class of 60 pupils\nhead of sports\npass rate moved from 61% to 78% in 2024', 'Teach a Grade 5 class of 60 pupils\nHead of sports\nPass rate moved from 61% to 78% in 2024'],
    ['I lead a team of 20 prayer warriors and I raised 5000 kwacha', 'Lead a team of 20 prayer warriors\nRaised 5,000 kwacha'],
  ])('accepts: %s', (own, now) => expect(rewordsJob(now.split('\n'), own)).toBe(true));

  it.each([
    [helper, 'Help count stock for the manager every week in excel, help train 2 new people'], [helper, 'Help the manager count stock every week with barcode scanners\nHelp train 2 new people'],
    [helper, 'In charge of stock count every week\nHelp train 2 new people'], [helper, 'Manage stock every week\nHelp train 2 new people'], [helper, 'Count stock every week with the manager\nHelp train 2 new people'],
    [helper, 'Help the manager count stock every week'], [helper, 'Help the manager count stock every month\nHelp train 2 new people'],
    ['I assisted the accountant with invoices. I did not handle cash', 'Assisted the accountant with invoices\nHandled cash'], ['refused to handle cash. count stock', 'Handle cash\nCount stock'],
    ['hoping to lead a team, I count stock', 'Lead a team\nCount stock'], ['I was trained by the manager to count stock', 'Trained the manager to count stock'], ['Supervised by foreman, laid bricks', 'Supervised foreman\nLaid bricks'],
    ['almost doubled sales', 'Doubled sales'], ['served 20 customers a day', 'Served 20 customers per month'], ['served 20 customers a day', 'Served 20 customers'], ['sales target 50 cars, sold 5 cars', 'Sold 50 cars, sales target 5 cars'],
    ['moved pass rate from 61% to 78%', 'Moved pass rate from 78% to 61%'], ['I lead a team of 20 warriors and raised 5000 kwacha', 'Lead a team of 5000 warriors\nRaised 20 kwacha'],
    ['i count stock every week. i drive the truck to Ndola.', 'Count stock every week'], ['up to 5 staff report to me', 'Report to 5 staff'], ['managed the shop until 2019', 'Managed the shop since 2019'], ['i used to lead the choir', 'Lead the choir'],
    ['sold over 100 cars', 'Sold 100 cars'], ['the manager who trained me counts stock', 'Trained the manager, count stock'], ['worked as acting manager', 'Worked as manager'],
    ['I worked with a nurse at the clinic', 'Work as a nurse at the clinic'], ['I worked with a nurse at the clinic', 'Nurse at the clinic'], ['work with the head accountant filing invoices', 'Work as head accountant, filing invoices'], ['I worked for the manager, count stock', 'Worked as manager\nCount stock'],
    ['I saw surgery performed and clean wards', 'Performed surgery\nClean wards'], ['I was trained by the manager to count stock', 'Trained the manager by counting stock'], ['Reported to the finance manager and filed invoices', 'Finance manager, reported and filed invoices'],
    ['5 staff and 20 shops', '5 shops and 20 staff'],
    ['report to the owner and director. count stock', 'Report to the owner\nDirector\nCount stock'], ['i help count stock and train staff', 'Help count stock\nTrain staff'], ['helped the accountant do payroll and manage cash', 'Helped the accountant do payroll\nManage cash'],
    ['the doctor and I ran the clinic', 'Doctor\nRan the clinic'], ['worked with a nurse and\ndoctor', 'Worked with a nurse\nDoctor'], ['Reported to:\nDirector\ncount stock', 'Reported to\nDirector\nCount stock'], ['acting manager and director', 'Acting manager\nDirector'], ['met doctors and engineers', 'Met doctors\nEngineers'],
    ['nurse assisted me', 'Assisted nurse me'], ['worked as nursing aide', 'Work nursing aide'], ['sold cars for 5 years', 'Sold 5 cars for years'], ['assistant to the head teacher', 'Assistant head teacher'], ['I know a nurse', 'Nurse'], ['trained the nurse who performed surgery', 'Trained the nurse, performed surgery'],
  ])('refuses: %s / %s', (own, now) => expect(rewordsJob(now.split('\n'), own)).toBe(false));
});

describe('a headline', () => {
  const known = ['Stores Clerk', 'Lead Pastor', 'Student Nurse', 'Assistant Accountant', 'PA to Manager', 'Monitoring and Evaluation Officer', 'Stock control', 'Nursing', 'Accounting', 'Full stack developer', 'AI', 'Hoping to be a pilot', 'Assistant to the Director'];
  it.each(['Stores Clerk skilled in stock control', 'Full stack developer and stores clerk', 'Lead Pastor skilled in accounting and AI', 'Monitoring and Evaluation Officer', 'Student Nurse', 'PA to Manager'])('accepts: %s', (text) => expect(namesTheWork(text, known)).toBe(true));
  it.each(['Nurse', 'Accountant', 'Manager', 'Evaluation Officer', 'Manager and accountant', 'Stores manager', 'Lead accountant, Zanaco', 'Lead stores clerk', 'Lead developer', 'Stores clerk with 20 years of stock control', 'Senior stores clerk', 'Experienced stores clerk', 'Pilot', 'Assistant Director', 'Director', ''])('refuses: %s', (text) => expect(namesTheWork(text, known)).toBe(false));
});

describe('a summary', () => {
  const jobs = [{ title: 'Stores Clerk', organisation: 'Kabwata Hardware', years: '2021 to now' }, { title: 'Accounting Intern', organisation: 'Zanaco', years: '2018 to 2019' }, { title: 'Assistant Manager', organisation: 'Chilenje Traders', years: '2015 to 2018' }, { title: 'Assistant to the Manager', organisation: 'Zambeef', years: '2014 to 2015' }];
  const ok = (text: string, studies = ['Certificate, Accounting, Evelyn Hone College']) => summarises(text, jobs, { headline: null, skills: ['Excel'], studies });
  it.each([
    'Stores Clerk at Kabwata Hardware since 2021. Previously an Accounting Intern at Zanaco. Knows Excel.', 'Stores Clerk at Kabwata Hardware, skilled in Excel.',
    'Accounting Intern at Zanaco from 2018 to 2019. Holds a Certificate in Accounting from Evelyn Hone College.', 'Assistant Manager at Chilenje Traders from 2015 to 2018.',
  ])('accepts: %s', (text) => expect(ok(text)).toBe(true));
  it.each([
    'Accountant at Zanaco.', 'Manager at Chilenje Traders since 2015.', 'Manager at Chilenje Traders.', 'Stores Clerk at Zanaco since 2021.', 'Stores Clerk at Kabwata Hardware with payroll experience.', 'Stores Clerk at Kabwata Hardware, filing 300 invoices.', 'Stores Clerk at Kabwata Hardware, counting stock every Friday.',
    'Stores Clerk at Kabwata Hardware and Accounting Intern at Zanaco.', 'Filed 300 invoices.', 'Accounting Intern at Zanaco since 2018.', 'Previously a Stores Clerk at Kabwata Hardware.', 'Stores Clerk at Kabwata Hardware since 2018.', 'Accounting Intern.  Accountant.', 'Assistant Manager at Zambeef.', 'Assistant to the Manager at Zambeef, as a nurse.',
  ])('refuses: %s', (text) => expect(ok(text)).toBe(false));
  it('leaves an unfinished study out', () => expect(ok('Holds a Certificate in Accounting from Evelyn Hone College.', ['Certificate, Accounting, Evelyn Hone College (not finished)'])).toBe(false));
});

it('compares forms of a word, not only its first letters', () => {
  expect(new Set(['sold', 'sell', 'selling', 'sells'].map(stem)).size).toBe(1);
  expect(stem('manage')).not.toBe(stem('manager'));
});

it.each([
  ['I report to the owner and director', 'Director at Kabwata Hardware since 2021.'], ['I report to the owner and director', 'Stores Clerk and director at Kabwata Hardware since 2021.'],
  ['I assist nurses, doctors and drivers', 'Doctor at Kabwata Hardware.'], ['I worked with a nurse and doctor', 'Works as a doctor.'], ['the doctor and I ran the clinic', 'Doctor at Kabwata Hardware since 2021.'], ['Reported to:\nDirector', 'Director at Kabwata Hardware since 2021.'], ['I want to be:\nmanager', 'Manager with Excel.'], ['I was trained by a pilot and engineer, count stock', 'Engineer with Excel.'],
])('keeps free text out of a summary: %s / %s', (_said, summary) => {
  const job = { title: 'Stores Clerk', organisation: 'Kabwata Hardware', years: '2021 to now' };
  expect(summarises(summary, [job], { headline: null, skills: ['Excel'], studies: [] })).toBe(false);
  expect(summarises('Works as a Stores Clerk at Kabwata Hardware since 2021.', [job], { headline: null, skills: [], studies: [] })).toBe(true);
});
