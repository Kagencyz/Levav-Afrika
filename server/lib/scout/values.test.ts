import { describe, expect, it } from 'vitest';
import { againstOurValues } from './values';

describe('jobs Levav leaves out (PDR-0058)', () => {
  it.each([
    ['Maintenance Planner', 'National Breweries Plc', ''],
    ['Sales Representative', 'Zambian Breweries', ''],
    ['Accountant', 'AB InBev', ''],
    ['Barista & Mixologist', 'Imilile Restaurant_Café_Bar', ''],
    ['Cashier', 'Chicago Bar', ''],
    ['Shop Manager', 'Silverspring Entertainment', 'A retail betting shop in Lusaka is hiring an experienced manager. The role covers staff.'],
    ['Accountant', 'Acme Ltd', 'Acme is a leading sports betting company in Zambia.'],
    ['Cashier', 'Betway Zambia', ''], ['Cashier', 'PremierBet', ''],
    ['Casino Dealer', 'A Hotel', ''], ['Gaming Floor Attendant', 'A Hotel', ''],
    ['Barman', 'A Lodge', ''], ['Barwoman', 'A Lodge', ''], ['Bar Attendant', 'A Hotel', ''], ['Barkeeper', null, ''],
    ['Accountant', 'Livingstone Casino & Hotel', ''], ['Bar Manager, Mika Lodge', null, ''], ['Cashier - Chicago Bar', null, ''],
    ['Night Club Manager', null, ''], ['Whisky Brand Manager', 'A Distributor', ''], ['Castle Lager Ambassador', null, ''], ['Spirits Sales Rep', 'Diageo', ''],
  ])('leaves out %s at %s', (title, employerName, description) => expect(againstOurValues({ title, employerName, description })).toBe(true));

  it.each([
    ['Food and Beverage Supervisor', 'Mika Lodge', 'Oversees the restaurant and bar, scheduling and stock.'],
    ['Accountant', 'Protea Hotel, Restaurant & Bar', ''],
    ['Waiter', 'Lodge Restaurant & Bar', ''],
    ['Accountant at Protea Hotel, Restaurant & Bar', null, ''], ['Chef – Mika Lodge Restaurant and Bar', null, ''],
    ['Lawyer admitted to the Zambian Bar', null, ''], ['Cashier', 'Brewer & Sons Hardware', ''],
    ['Receptionist', 'Lakeside', 'A hotel with a pool, casino and restaurant is hiring a receptionist.'],
    ['Accountant', 'An Audit Firm', 'Our clients include mines, banks and breweries.'],
    ['Security Guard', 'A Guarding Company', 'Experience guarding banks, casinos and malls.'],
    ['Sales Representative', 'A Boiler Company', 'Sells boilers to the brewery and dairy industry.'],
    ['Teacher', 'A School', 'No gambling, smoking or drinking on site.'],
    ['Programme Officer', 'An NGO', 'Leads work that prevents gambling and alcohol harm.'],
    ['Alcohol and Drug Abuse Counsellor', 'A Clinic', ''],
    ['Bar Fixer', 'A Builder', ''], ['Steel Bar Fixer', 'A Builder', ''], ['Reinforcement Bar Fitter', 'A Builder', ''], ['Bar Bender', 'A Builder', ''],
    ['Geologist', 'De Beers Group', ''], ['Nurse', 'Dr Kibet Clinic', ''], ['Teacher', 'Alphabet Preschool', ''],
    ['Juice Bar Attendant', 'A Gym', ''], ['Cook', 'The Coffee Bar', ''], ['Bar-code Technician', 'A Shop', ''],
    ['Legal Officer, member of the Bar', 'A Law Firm', ''], ['Officer', 'Bar Council', ''],
    ['Driver', 'Talent House Ltd', 'A client that makes handcrafted bean-to-bar chocolates.'],
    ['Accountant', 'Barrick Mining Corporation', 'Better reporting for the business.'],
  ])('keeps %s at %s', (title, employerName, description) => expect(againstOurValues({ title, employerName, description })).toBe(false));
});
