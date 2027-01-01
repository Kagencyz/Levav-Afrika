import { describe, expect, it } from 'vitest';
import { fairBrief, isFair } from './fairBrief.js';

describe('an employer describes the work, not who the person is', () => {
  it.each([
    ['We need a young lady aged 20 to 30 to run reception', ['young', 'aged 20 to 30', 'lady']],
    ['Receptionist, female, between 20 and 35 years old', ['female', 'between 20 and 35 years old']],
    ['Driver, not older than 35 years, must be Christian', ['not older than 35 years', 'Christian']],
    ['Sales person, single with no children, attractive', ['single', 'with no children', 'attractive']],
    ['Bemba people only, able-bodied', ['Bemba people only', 'able-bodied']],
    ['Cashier. Ladies only. Age: 18-25', ['Ladies only', 'Age: 18-25']],
    ['A man who can drive trucks', ['man']],
    ['We want ladies for the front desk', ['ladies']], ['Need 2 women', ['women']], ['Gender: F', ['Gender: F']], ['Cashier, female-only', ['female-only']], ['A salesgirl for the shop', ['salesgirl']],
    ['Must be young', ['young']], ['Young and energetic', ['young']], ['Driver, under 35', ['under 35']], ['Must be below 30', ['below 30']], ['Between 25 and 35 years', ['Between 25 and 35 years']], ['Age should not exceed 35', ['Age should not exceed 35']], ['Someone in their 20s', ['in their 20s']],
    ['No married women', ['No married women']], ['No pregnant women', ['No pregnant women']], ['Must not have kids', ['Must not have kids']], ['God-fearing', ['God-fearing']], ['Must be saved', ['Must be saved']],
    ['Must be Bemba', ['Must be Bemba']], ['Bemba driver wanted', ['Bemba']], ['No Bembas', ['No Bembas']], ['Must not be disabled', ['Must not be disabled']], ['No albinos', ['No albinos']], ['No epilepsy', ['No epilepsy']],
    ['Maximum 30 years old, married', ['Maximum 30 years old', 'married']],
  ])('takes it out of "%s"', (text, out) => {
    const result = fairBrief(text);
    expect(result.leftOut.map((one) => one.toLowerCase()).sort()).toEqual(out.map((one) => one.toLowerCase()).sort());
    expect(fairBrief(result.text).leftOut).toEqual([]);
  });
  it.each([
    'Nurse for the female ward, at least 5 years of experience', 'Teacher at a Catholic school who works with children aged by grade', 'Must speak Bemba and Nyanja fluently', 'Accountant with over 10 years experience', 'Manage a team of over 20 drivers',
    'Nurse on the female medical ward', 'Work in the female surgical ward', 'Male circumcision provider', 'Caregiver for an elderly man at home', 'Train young people aged 15 to 24', 'Mentor girls aged 10 to 19', 'Teach children aged 10 to 14', 'Catholic Relief Services field officer', 'Adventist Development and Relief Agency', 'Search female visitors at the gate', 'Carry out male and female searches', 'Sell female shoes', 'Sell beautiful dresses', 'Run a Christian bookshop', 'Aged 90 debtors analysis', 'Age 30 days debtors report', 'Speaks Bemba or Nyanja', 'Must speak Bemba', '5 to 10 years of experience', 'Between 10 and 15 years of experience',
    'Single point of contact for suppliers', 'Single and double entry bookkeeping', 'Midwife caring for pregnant women', 'Beautiful website designs', "Sells women's clothes", 'Caregiver for young children', 'Youth programme officer', 'Security guard, 12 hour shifts', 'Man-made fibre technician', 'Works with male and female patients', 'Counsellor for people living with HIV', 'Under 24 months of contracts',
  ])('leaves the work in "%s"', (text) => expect(fairBrief(text)).toEqual({ text, leftOut: [] }));
  it('refuses a list item that is only about who someone is, and keeps the work', () => {
    for (const bad of ['mother', 'wife', 'HIV positive', 'living with HIV', 'wheelchair', 'deaf', 'epilepsy', 'children', 'church member', 'Zambian', 'female', 'young']) expect(isFair(bad)).toBe(false);
    for (const good of ['HIV counselling', 'child care', 'Bemba', 'Sage 50', 'family law', 'health education', 'C#']) expect(isFair(good)).toBe(true);
  });
});
