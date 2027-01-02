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
    ['Need someone between 20 and 30', ['between 20 and 30']], ['Must be 25 to 35', ['25 to 35']], ['Candidate should be 25-35', ['25-35']], ['Driver, 18-25 years', ['18-25 years']], ['Waiter, 35 and below', ['35 and below']], ['Not older than 30', ['Not older than 30']], ['maximum 35 years', ['maximum 35 years']], ['Aged 18+', ['Aged 18+']], ['No old people', ['No old people']],
    ['Lady receptionist', ['Lady']], ['Only men should apply', ['Only men should apply']], ['Women should not apply', ['Women should not apply']], ['Shop assistant (F)', ['(F)']], ['Must be a mother', ['Must be a mother']], ['No people with disabilities', ['No people with disabilities']], ['Must attend church', ['Must attend church']],
    ['Must be Zambian', ['Must be Zambian']], ['Accountant, Zambians only', ['Zambians only']], ['No foreigners', ['No foreigners']], ['Driver, Zambian citizen', ['Zambian citizen']], ['Foreigners need not apply', ['Foreigners need not apply']], ['Nationality: Zambian', ['Nationality: Zambian']], ['Cook, Zambian, clean kitchen', ['Zambian']], ['Zambian candidate who knows Sage', ['Zambian']], ['Locals only', ['Locals only']], ['No Zimbabweans', ['No Zimbabweans']], ['Indian cashier', ['Indian']],
    ['Maximum 30 years old, married', ['Maximum 30 years old', 'married']],
  ])('takes it out of "%s"', (text, out) => {
    const result = fairBrief(text);
    expect(result.leftOut.map((one) => one.toLowerCase()).sort()).toEqual(out.map((one) => one.toLowerCase()).sort());
    expect(fairBrief(result.text).leftOut).toEqual([]);
  });
  it.each([
    'Nurse for the female ward, at least 5 years of experience', 'Teacher at a Catholic school who works with children aged by grade', 'Must speak Bemba and Nyanja fluently', 'Accountant with over 10 years experience', 'Manage a team of over 20 drivers',
    'Knows Zambian labour law', 'Zambian tax returns and VAT', 'Must be a Zambian registered nurse', 'Cook Indian and Chinese food', 'Knows the local market', 'Case worker for refugees', 'Handle foreign exchange', 'Teach the Zambian curriculum',
    'Midwife for pregnant women', 'Catholic Secretariat accountant', 'Sell male perfumes', 'Hire women farmers coordinator', 'Between 10 and 15 years in mining', '10 to 15 years in sales', 'Supervise between 20 and 30 staff', 'Loads must be between 20 and 30 tonnes', 'Temperature should be 18 to 25 degrees', 'Teams of not more than 20',
    'Nurse on the female medical ward', 'Work in the female surgical ward', 'Male circumcision provider', 'Caregiver for an elderly man at home', 'Train young people aged 15 to 24', 'Mentor girls aged 10 to 19', 'Train youth aged 18 to 35', 'Teach children aged 10 to 14', 'Catholic Relief Services field officer', 'Adventist Development and Relief Agency', 'Search female visitors at the gate', 'Carry out male and female searches', 'Sell female shoes', 'Sell beautiful dresses', 'Run a Christian bookshop', 'Aged 90 debtors analysis', 'Age 30 days debtors report', 'Speaks Bemba or Nyanja', 'Must speak Bemba', '5 to 10 years of experience', 'Between 10 and 15 years of experience',
    'Single point of contact for suppliers', 'Single and double entry bookkeeping', 'Midwife caring for pregnant women', 'Beautiful website designs', "Sells women's clothes", 'Caregiver for young children', 'Youth programme officer', 'Security guard, 12 hour shifts', 'Man-made fibre technician', 'Works with male and female patients', 'Counsellor for people living with HIV', 'Under 24 months of contracts',
  ])('leaves the work in "%s"', (text) => expect(fairBrief(text)).toEqual({ text, leftOut: [] }));
  it('refuses a list item that is only about who someone is, and keeps the work', () => {
    for (const bad of ['mother', 'wife', 'HIV positive', 'living with HIV', 'wheelchair', 'deaf', 'epilepsy', 'children', 'church member', 'Zambian', 'female', 'young']) expect(isFair(bad)).toBe(false);
    for (const good of ['HIV counselling', 'child care', 'Bemba', 'Sage 50', 'family law', 'health education', 'C#']) expect(isFair(good)).toBe(true);
  });
  it('never lets a nationality decide, and keeps languages and work about a country', () => {
    for (const bad of ['Only hire Zambians', 'Need a Zambian', 'Zambian accountant needed', 'We are looking for a Zambian chef', 'Foreigners not allowed', 'Foreigners only', 'Foreign nationals need not apply', 'Must hold a Zambian passport', 'Zambian passport holders only', 'Must have a green NRC', 'Hire only Chinese people', 'Zambians are preferred', 'Applicants must be Zambians', 'Should be a citizen of Zambia', 'Accountant from Zambia only', 'Zambian or Malawian driver', 'We do not hire foreigners', 'Nationals of Zambia only', 'Zambian driver']) {
      const read = fairBrief(bad);
      expect([bad, read.leftOut.length > 0]).toEqual([bad, true]);
      expect(read.text).not.toMatch(/zambian|foreign|chinese|green nrc/i);
    }
    for (const fine of ['Translator who speaks English, Chinese, French', 'Must be Chinese speaker', 'Only Chinese speakers', 'We need a Chinese teacher', 'Help clients with Zambian passport applications', 'Looking for Zambian law experience', 'We need an African fashion designer', 'Must have a valid passport for travel', 'Serve foreign visitors and Chinese customers', 'Import goods from China', 'Sell to Zambian and Malawian customers', 'Report in Zambian kwacha']) expect([fine, fairBrief(fine)]).toEqual([fine, { text: fine, leftOut: [] }]);
    for (const bad of ['Zambian passport', 'Green NRC', 'Zambian', 'passport']) expect(isFair(bad)).toBe(false);
    for (const fine of ['Chinese speaker', 'speaks Chinese', 'Zambian tax law']) expect(isFair(fine)).toBe(true);
  });
});
