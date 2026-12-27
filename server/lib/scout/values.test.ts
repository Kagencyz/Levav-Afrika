import { describe, expect, it } from 'vitest';
import { againstOurValues } from './values';

describe('jobs Levav leaves out (PDR-0058)', () => {
  it.each([
    ['Maintenance Planner', 'National Breweries Plc', ''],
    ['Sales Representative', 'Zambian Breweries', ''],
    ['Barista & Mixologist', 'Imilile Restaurant_Café_Bar', ''],
    ['Shop Manager', 'Silverspring Entertainment', 'A retail betting shop in Lusaka is hiring an experienced manager.'],
    ['Cashier', 'Betway Zambia', ''],
    ['Cashier', 'PremierBet', ''],
    ['Casino Dealer', 'A Hotel', ''],
    ['Barman', 'A Lodge', ''],
    ['Night Club Manager', null, ''],
  ])('leaves out %s at %s', (title, employerName, description) => expect(againstOurValues({ title, employerName, description })).toBe(true));

  it.each([
    ['Food and Beverage Supervisor', 'Mika Lodge', 'Oversees the restaurant and bar, scheduling and stock.'],
    ['Driver', 'Talent House Ltd', 'A client that makes handcrafted bean-to-bar chocolates.'],
    ['Barista', 'Vida e Caffe', 'Espresso drinks and brewing equipment.'],
    ['Bar Bender', 'A Builder', ''],
    ['Bar-code Technician', 'A Shop', ''],
    ['Legal Officer, Bar Association', 'Law Association of Zambia', ''],
    ['Teacher', 'Alphabet Preschool', ''],
    ['Accountant', 'Barrick Mining Corporation', 'Better reporting for the business.'],
    ['Public Relations Officer', 'Elizabeth Trust', ''],
    ['Cook', 'Bank of Zambia', ''],
  ])('keeps %s at %s', (title, employerName, description) => expect(againstOurValues({ title, employerName, description })).toBe(false));
});
