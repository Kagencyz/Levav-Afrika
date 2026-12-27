import { describe, expect, it } from 'vitest';
import { namesTheWork, onlyTheirWords, rewordsJob, summarises } from './theirWords.js';

const helper = 'i help the manager count stock every week and i help with training 2 new people';
describe('a job in better words', () => {
  const ok = (description: string, ...lines: string[]) => rewordsJob(lines, description, 'Stores Clerk\nKabwata Hardware');
  it('accepts tidier wording of the same facts', () => {
    expect(ok(helper, 'Help the manager count stock every week', 'Help train 2 new people')).toBe(true);
    expect(ok('i do stock count every friday. i receive goods from suppliers and check with the invoice. trained 2 new guys', 'Carry out a stock count every Friday', 'Receive goods from suppliers and check them against the invoice'.replace('against', 'with'), 'Trained 2 new people')).toBe(true);
    expect(ok('I lead a team of 12 volunteers', 'Lead a team of 12 volunteers')).toBe(true);
    expect(ok('Teach grade 5, class of 60 pupils\nhead of sports\npass rate moved from 61% to 78% in 2024', 'Teach a Grade 5 class of 60 pupils', 'Serve as head of sports', 'Saw the pass rate move from 61% to 78% in 2024')).toBe(true);
  });
  it.each([
    'Help count stock for the manager every week in excel and quickbooks, training 2 new people', 'Help the manager count stock every week with barcode scanners and train 2 new people',
    'Help the manager count stock every week, halving stock losses, training 2 new people', 'In charge of stock count every week, help training 2 new people', 'Manage stock every week and help train 2 new people',
    'Help the manager count stock every week for 2 warehouses, training new people', 'Count stock every week with the manager\nHelp train 2 new people', 'Help the manager count stock every week',
  ])('refuses: %s', (text) => expect(ok(helper, ...text.split('\n'))).toBe(false));
  it('never turns a no into a yes, swaps numbers or loses a duty', () => {
    expect(ok('I assisted the accountant with invoices for 3 months. I did not handle cash', 'Assisted the accountant with invoices for 3 months', 'Handled cash')).toBe(false);
    const team = 'I lead a team of 20 prayer warriors and I raised 5000 kwacha';
    expect(ok(team, 'Lead a team of 5000 prayer warriors', 'Raised 20 kwacha')).toBe(false);
    expect(ok(team, 'Lead a team of 20 prayer warriors', 'Raised 5,000 kwacha')).toBe(true);
    expect(ok('i count stock every week. i drive the truck to Ndola. i train new clerks.', 'Count stock every week')).toBe(false);
  });
});

describe('a headline', () => {
  const known = ['Stores Clerk', 'Lead Pastor', 'Accounting Intern', 'Stock control', 'Full stack developer', 'AI', 'Accounting'];
  it.each(['Stores Clerk skilled in stock control', 'Full stack developer and stores clerk', 'Lead Pastor with accounting and AI skills'])('accepts: %s', (text) => expect(namesTheWork(text, known)).toBe(true));
  it.each(['Manager and accountant', 'Stores manager', 'Lead accountant, Zanaco', 'Lead stores clerk', 'Lead developer', 'Stores clerk with 20 years of stock control', 'Senior stores clerk', 'Award-winning stores clerk'])('refuses: %s', (text) => expect(namesTheWork(text, known)).toBe(false));
});

describe('a summary', () => {
  const jobs = [{ title: 'Stores Clerk', organisation: 'Kabwata Hardware', years: '2021 to now', description: 'I count stock every Friday. I helped the accountant with payroll' }, { title: 'Accounting Intern', organisation: 'Zanaco', years: '2018 to 2019', description: 'Filed 300 invoices' }];
  const ok = (text: string, studies = ['Certificate in Accounting, Evelyn Hone College']) => summarises(text, jobs, ['Excel', ...studies], 'i know stores');
  it('accepts true sentences, one employer in each', () => expect(ok('Stores Clerk at Kabwata Hardware since 2021, counting stock every Friday. Previously an Accounting Intern at Zanaco. Knows Excel.')).toBe(true));
  it.each(['Accountant at Zanaco.', 'Stores Clerk at Zanaco since 2021.', 'Stores Clerk at Kabwata Hardware with payroll experience.', 'Stores Clerk at Kabwata Hardware, filing 300 invoices.', 'Stores Clerk at Kabwata Hardware and Accounting Intern at Zanaco.', 'Filed 300 invoices.'])('refuses: %s', (text) => expect(ok(text)).toBe(false));
  it('leaves the summary alone when something is unfinished', () => expect(ok('Accounting Intern at Zanaco with a Certificate in Accounting from Evelyn Hone College.', ['Certificate in Accounting, Evelyn Hone College (not finished)'])).toBe(false));
});

it('compares forms of a word, not only its first letters', () => {
  expect(onlyTheirWords('Selling and counting', 'sold, counts')).toBe(true);
  expect(onlyTheirWords('Manage', 'the manager')).toBe(false);
});
