import { describe, expect, it } from 'vitest';
import { faithful, prepareCv, saysMore, type CvText, type Reply } from './improveCv.js';

const cv: CvText = {
  headline: 'Free people free people', summary: 'I am a senior engineer with 15 years of experience',
  jobs: [
    { id: 'a', title: 'Stores Clerk', organisation: 'Kabwata Hardware', years: '2021 to now', description: 'i count stock every week and i help with training 2 new people' },
    { id: 'b', title: 'Lead Pastor', organisation: 'Grace Church', years: '2015 to now', description: 'I lead a team of 20 prayer warriors' },
    { id: 'c', title: 'Cashier', organisation: 'Shoprite', years: '2012 to 2014', description: null },
  ],
  education: ['Bachelor, Development Studies, UNZA'], skills: ['Full stack developer', 'AI'],
};
const none: Reply = { concerns: [], headline: null, summary: null, jobs: [], questions: [] };
const run = (reply: Partial<Reply>) => faithful({ ...none, ...reply }, cv, (value) => value);

describe('a suggestion may not say more than the person did', () => {
  const said = cv.jobs[0]!.description!;
  it.each(['Count stock every week and help train 2 new people', 'Counted stock weekly\nHelped with training for 2 new people'])('fine: %s', (line) => expect(saysMore(line, said)).toBe(false));
  it.each(['Led stock counts every week', 'Trained 3 new people', 'Reduced stock losses', 'Counted stock with SAP', 'Managed the store', 'Built a stock system', 'Senior stock counter', 'Counted stock [PLACE]', 'Serve customers politely at the front desk'])('too much: %s', (line) => expect(saysMore(line, said)).toBe(true));
});

describe('what the member is shown', () => {
  it('keeps true wording, and never moves a fact between jobs', () => {
    const found = run({ jobs: [{ job: 1, lines: ['- Count stock every week', 'Help train 2 new people'] }, { job: 2, lines: ['Lead a team of 20 prayer warriors', 'Count stock every week'] }] });
    expect(found.jobs).toEqual([{ id: 'a', description: 'Count stock every week\nHelp train 2 new people' }]);
  });
  it('drops a rewrite that loses a number, writes for an empty job, repeats a job or names one that is not there', () => {
    expect(run({ jobs: [{ job: 1, lines: ['Count stock every week'] }, { job: 3, lines: ['Served customers'] }, { job: 9, lines: ['Anything'] }] }).jobs).toEqual([]);
    expect(run({ jobs: [{ job: 2, lines: ['Lead 20 prayer warriors'] }, { job: 2, lines: ['Lead a team of 20'] }] }).jobs).toHaveLength(1);
  });
  it('builds a headline from titles and skills, and refuses a bigger one', () => {
    expect(run({ headline: 'Full stack developer and stores clerk' }).headline).toBe('Full stack developer and stores clerk');
    expect(run({ headline: 'Award-winning technology founder' }).headline).toBeNull();
    expect(run({ headline: 'Free People, Free People!' }).headline).toBeNull();
  });
  it('accepts a true summary in ordinary sentences, and refuses a name slipped in', () => {
    const summary = "Stores Clerk at Kabwata Hardware since 2021. Holds a Bachelor's degree in Development Studies from UNZA. Previously a cashier at Shoprite.";
    expect(run({ summary }).summary).toBe(summary);
    expect(run({ summary: summary.replace('Previously a cashier', 'Zambeef cashier') }).summary).toBeNull();
  });
  it('points at a doubtful claim, and never repeats it in new wording', () => {
    const concern = { quote: 'senior engineer', kind: 'unproven', why: 'No job on your CV is an engineering job.' };
    expect(run({ concerns: [concern], summary: 'Senior engineer. Stores Clerk at Kabwata Hardware since 2021.' })).toMatchObject({ concerns: [concern], summary: null });
    expect(run({ concerns: [{ ...concern, quote: 'award-winning nurse' }] }).concerns).toEqual([]);
  });
  it('asks, and does not tell', () => {
    expect(run({ questions: ['Which jobs were your 15 years as an engineer in?', 'Add that you worked at MTN.', 'Did you serve 300 customers a day?'] }).questions).toEqual(['Which jobs were your 15 years as an engineer in?']);
  });
});

it('sends no name, phone or email, and puts a name back', () => {
  const { messages, restore } = prepareCv({ ...cv, summary: 'Ezra Mchinzi, call 0977 141 459 or ezra@example.com' }, { names: ['Ezra Mchinzi'], phone: '0977 141 459', email: 'ezra@example.com' });
  expect(messages[1]!.content).not.toMatch(/Ezra|Mchinzi|0977|example\.com/);
  expect(messages[1]!.content).toContain('Kabwata Hardware');
  expect(restore('[NAME3]')).toMatch(/Ezra Mchinzi|\[NAME3\]/);
});
