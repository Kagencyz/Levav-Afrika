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
    ['Maximum 30 years old, married', ['Maximum 30 years old', 'married']],
  ])('takes it out of "%s"', (text, out) => {
    const result = fairBrief(text);
    expect(result.leftOut.map((one) => one.toLowerCase()).sort()).toEqual(out.map((one) => one.toLowerCase()).sort());
    expect(isFair(result.text)).toBe(true);
  });
  it.each([
    'Nurse for the female ward, at least 5 years of experience', 'Teacher at a Catholic school who works with children aged by grade', 'Must speak Bemba and Nyanja fluently', 'Accountant with over 10 years experience', 'Manage a team of over 20 drivers',
    'Single point of contact for suppliers', 'Single and double entry bookkeeping', 'Midwife caring for pregnant women', 'Beautiful website designs', "Sells women's clothes", 'Caregiver for young children', 'Youth programme officer', 'Security guard, 12 hour shifts', 'Man-made fibre technician', 'Works with male and female patients', 'Counsellor for people living with HIV', 'Under 24 months of contracts',
  ])('leaves the work in "%s"', (text) => expect(fairBrief(text)).toEqual({ text, leftOut: [] }));
});
