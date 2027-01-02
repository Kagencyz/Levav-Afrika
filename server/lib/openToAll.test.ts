import { describe, expect, it } from 'vitest';
import { shutsPeopleOut } from './openToAll';

const body = (requirements: string, title = 'Cashier', employerName = 'A Shop') => shutsPeopleOut({ title, employerName, description: 'A shop in Lusaka is hiring.', requirements });

describe('work open to everyone (PDR-0074)', () => {
  it.each(['Site HR Assistant (Male)', 'Sales Lady', 'Female Cashier', 'Accountant - Female', 'Receptionist (Female only)', 'Male Driver', 'Housemaid', 'Garden Boy', 'Tea Girl', 'Waitress', 'Sales Ladies x3', 'Office Lady'])('refuses the title %s', (title) =>
    expect(shutsPeopleOut({ title, description: '', requirements: '' })).not.toBeNull());

  it.each([
    '- Must be female', '- Female', '- Male, 25 to 35', 'Females only.', '- Only males should apply', 'We are looking for a young lady to join us', '- Preferably female', 'Male candidates preferred', 'Sex: Male', 'Gender: Female', '- Must be a mature man', 'Ladies only', 'We need two female cleaners', 'Only women are encouraged to apply',
    '- Be aged between 20 and 35 years', '- Age of not more than 25 years old', '- 25 or younger on 31 December 2026', '- Aged 18 to 35', '- Age: 20-30', '- Not more than 35 years old', '- Must be between 25 and 40 years old', '- Must be below 30 years', '- Maximum age 40', '- 20 to 35 years old', 'Applicants aged 20 - 30 should apply', '- Should not be older than 35 years', '- Age limit: 35 years',
    '- Must be single', '- Marital status: Married', '- Single ladies', '- Must be married', '- Should be a Christian', 'Muslims only', '- Must be Bemba by tribe', '- Good looking', '- Must be HIV negative', '- Must not be pregnant',
  ])('refuses "%s"', (line) => expect(body(line)).not.toBeNull());

  it.each([
    ['Chairman of the Board', ''], ['Foreman', ''], ['Waiter/Waitress', ''], ['Salesman or Saleslady', ''], ['Male Ward Nurse', ''], ['Gender and Safeguards Officer', ''], ['Ladies Wear Designer', ''], ['Nurse – Male Circumcision Programme', ''], ['Maintenance Planner', ''], ['Warehouse Man Power Planner', ''],
    ['Cashier', '- Women are encouraged to apply'], ['Cashier', 'Male or female candidates may apply'], ['Cashier', 'Open to men and women'], ['Cashier', 'We hire regardless of sex, age, religion or marital status'],
    ['Cashier', '- At least 18 years old'], ['Cashier', '- Must be 18 years and above'], ['Cashier', '- Must be over 21 years of age'], ['Cashier', '- 10 to 15 years of experience'], ['Cashier', '- Not more than 10 years since you qualified'], ['Cashier', '- Must have between 10 and 15 years experience'],
    ['Teacher', 'Teach children aged 10 to 12 years'], ['Nurse', 'Care for patients aged between 15 and 49'], ['Officer', 'Carry out a household survey of women who had a live birth'], ['Officer', 'Works with women-led and youth-led enterprises'], ['Officer', 'Looking for women farmers? No: lead work with women farmers'], ['Officer', '- Must be a single point of contact for clients'], ['Officer', 'Combine documents into a single PDF'], ['Officer', '- Must be physically fit to work underground'], ['Officer', 'HIV prevention programme'], ['Officer', 'Apply by 15 to 20 January'],
  ])('keeps %s: %s', (title, line) => expect(body(line, title)).toBeNull());

  it('lets a church ask for its own faith, and no one else', () => {
    expect(body('- Must be a born again Christian', 'Church Administrator', 'Faith Lifestyle Ministries')).toBeNull();
    expect(body('- Must be a born again Christian', 'Cashier', 'A Shop')).not.toBeNull();
    expect(body('- Must be female', 'Church Administrator', 'Faith Lifestyle Ministries')).not.toBeNull();
  });
  it('gives back the words, so an admin can see why', () => expect(body('- Be aged between 20 and 35 years')).toBe('Be aged between 20 and 35 years'));
  it('is quick on a very long advert', () => {
    const start = Date.now();
    body(`${'must be a young honest smart reliable '.repeat(600)}\n${'male '.repeat(3000)}`);
    expect(Date.now() - start).toBeLessThan(1500);
  });
});
