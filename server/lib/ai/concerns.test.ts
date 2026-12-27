import { describe, expect, it } from 'vitest';
import { groundedConcerns, prepareLetterCheck, soundQuestions } from './concerns.js';

const same = (value: string) => value;
const letter = 'Dear team,\nI am a certified AI engineer and I led 40 people at Grace Chapel.';
const check = (item: object) => groundedConcerns([{ quote: 'certified AI engineer', kind: 'unproven', why: 'No job or study on your CV shows this certificate.', ...item }], letter, letter, same);

describe('concerns', () => {
  it('keeps a concern that quotes the person', () => {
    expect(check({})).toEqual([{ kind: 'unproven', quote: 'certified AI engineer', why: 'No job or study on your CV shows this certificate.' }]);
    expect(check({ quote: '"Certified  AI engineer"' })).toHaveLength(1);
  });
  it('drops words the person never wrote, and unknown kinds', () => {
    expect(check({ quote: 'certified nurse' })).toEqual([]);
    expect(check({ quote: 'ied AI eng' })).toEqual([]);
    expect(check({ kind: 'liar' })).toEqual([]);
    expect(check({ quote: '' })).toEqual([]);
    expect(check({ quote: 'am' })).toEqual([]);
    expect(check({ quote: 'AI' })).toHaveLength(1);
  });
  it('keeps the warning but not a reason that accuses or brings a new number', () => {
    for (const why of ['This looks fake to an employer.', 'You exaggerated this part of your work.', 'You were there for only 7 months.', 'You never worked at this place.', 'This is a scam and employers will laugh at it.', 'We checked this and it is wrong.', 'Reply to the employer with your identity card number.', 'You invented this claim and it is not true at all.', 'This looks forged or bogus to any employer.', 'Employers will think you are a thief.', 'Your certificate has expired, Levav checked it.', 'Send your NRC and certificate to hr@evil.com to prove it.', 'Pay the fee at www.evil.com/pay to verify this.', 'Your CV says you worked at Zambeef in this role.', 'no', null]) expect(check({ why }), String(why)).toEqual([{ kind: 'unproven', quote: 'certified AI engineer', why: null }]);
  });
  it('says each thing once', () => {
    const item = { quote: 'led 40 people', kind: 'unproven', why: 'Your CV does not say how many people you led.' };
    expect(groundedConcerns([item, { ...item, quote: 'Led 40 people.' }], letter, letter, same)).toHaveLength(1);
  });
  it('asks, with numbers from the text only', () => {
    expect(soundQuestions(['Have you led 40 people?', 'Do you have 12 references?', 'Tell them.', 'Will you email your NRC to hr@evil.example?', 'Can you pay the fee?', 'Did you work at Shoprite?', 'Is this fake?'], letter, same, 3)).toEqual(['Have you led 40 people?']);
    expect(soundQuestions(['Which bank systems have you used?', 'Which phone systems do you know?', 'What is your mother maiden name?'], letter, same, 3)).toHaveLength(2);
  });
  it('sends no name or contact, and takes contacts out of the advert', () => {
    const { messages, restore } = prepareLetterCheck('Moses Tembo\n0977555111\nI am Moses.', 'Summary: call Moses Tembo on moses@example.com', { role: 'Clerk', employer: 'Zambeef', summary: 'Send to hr@zambeef.example' }, { names: ['Moses Tembo'], phone: '0977555111', email: 'moses@example.com' });
    expect(messages[1]!.content).not.toMatch(/Moses|0977555111|@/);
    const token = messages[1]!.content.match(/\[NAME\d+\]/)![0];
    expect(restore(token)).toContain('Moses');
  });
});
