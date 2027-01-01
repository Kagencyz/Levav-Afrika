import { describe, expect, it } from 'vitest';
import { checkListing, checkTask, firstError, lusakaToday } from './quickworkForm';

const listing = {
  offer: 'Bookkeeping for small shops',
  skills: 'Excel, Pastel',
  rate: '150',
  minHours: '',
  maxHours: '',
  availableFrom: '',
  availableUntil: '',
  onSite: true,
  remote: false,
  province: 'Lusaka',
  windows: [{ from: '09:00', to: '13:00' }],
};

const task = {
  title: 'Balance March books',
  details: 'Reconcile receipts and the cash book for one month.',
  doneMeans: 'Cash book matches the bank statement.',
  province: 'Lusaka',
  remote: false,
  startsOn: '2026-12-20',
  hours: '6',
  budget: '400',
};

describe('QuickWork form checks', () => {
  it('accepts valid forms', () => {
    expect(checkListing(listing)).toEqual({});
    expect(checkTask(task, '2026-12-18')).toEqual({});
  });

  it('marks each field the QA sweep found unmarked', () => {
    expect(checkTask({ ...task, startsOn: '2026-12-01' }, '2026-12-18')).toEqual({ startsOn: 'quickwork.field.pastDate' });
    expect(checkTask({ ...task, category: 'other', categoryDetail: ' ' }, '2026-12-18')).toEqual({ categoryDetail: 'quickwork.field.categoryDetail' });
    expect(checkListing({ ...listing, category: 'other' })).toEqual({ categoryDetail: 'quickwork.field.categoryDetail' });
    expect(checkListing({ ...listing, category: 'other', categoryDetail: 'Tailoring' })).toEqual({});
    expect(checkTask({ ...task, province: '' }, '2026-12-18')).toEqual({ province: 'quickwork.field.provinceTask' });
    expect(checkTask({ ...task, province: '', remote: true }, '2026-12-18')).toEqual({});
    expect(checkListing({ ...listing, minHours: '8', maxHours: '4' })).toEqual({ maxHours: 'quickwork.field.hoursOrder' });
    expect(checkListing({ ...listing, windows: [listing.windows[0], { from: '14:00', to: '12:00' }] })).toEqual({ window1: 'quickwork.field.timeOrder' });
  });

  it('marks empty required fields with approved copy instead of the browser message', () => {
    const errors = checkTask({ title: '', details: '', doneMeans: '', province: '', remote: false, startsOn: '', hours: '', budget: '' }, '2026-12-18');
    expect(Object.keys(errors).sort()).toEqual(['budget', 'details', 'doneMeans', 'hours', 'province', 'startsOn', 'title']);
    expect(firstError(errors, ['title', 'details', 'doneMeans', 'province', 'startsOn', 'hours', 'budget'])).toBe('title');
  });

  it('matches the server on amounts, hours and where', () => {
    expect(checkListing({ ...listing, rate: '10.005' }).rate).toBe('quickwork.field.amount');
    expect(checkListing({ ...listing, rate: '0' }).rate).toBe('quickwork.field.amount');
    expect(checkListing({ ...listing, rate: '1200.50' }).rate).toBeUndefined();
    expect(checkTask({ ...task, hours: '2.5' }, '2026-12-18').hours).toBe('quickwork.field.hours');
    expect(checkListing({ ...listing, onSite: false, remote: false }).where).toBe('quickwork.field.where');
    expect(checkListing({ ...listing, province: '' }).province).toBe('quickwork.field.provinceOnSite');
    expect(checkListing({ ...listing, availableFrom: '2027-01-10', availableUntil: '2027-01-01' }).availableUntil).toBe('quickwork.field.dateOrder');
  });

  it('agrees with the server on amounts, skills and years', () => {
    expect(checkListing({ ...listing, rate: '131072.02' }).rate).toBeUndefined();
    expect(checkListing({ ...listing, rate: '.5' }).rate).toBeUndefined();
    expect(checkListing({ ...listing, skills: Array.from({ length: 13 }, (_, n) => `skill ${n}`).join(',') }).skills).toBe('quickwork.field.skills');
    expect(checkListing({ ...listing, skills: 'x'.repeat(61) }).skills).toBe('quickwork.field.skills');
    expect(checkListing({ ...listing, availableFrom: '1999-12-31' }).availableFrom).toBe('quickwork.field.date');
    expect(checkTask({ ...task, startsOn: '2101-01-01' }, '2026-12-18').startsOn).toBe('quickwork.field.date');
  });

  it('uses the Lusaka date', () => {
    expect(lusakaToday(new Date('2026-12-18T22:30:00Z'))).toBe('2026-12-19');
  });

  it('refuses a task that could never be booked', () => {
    expect(checkTask({ ...task, budget: '300', hours: '3', budgetUnit: 'hour' }, '2026-12-18').budget).toBe('quickwork.error.QW_TASK_MIN');
    expect(checkTask({ ...task, budget: '350', hours: '3', budgetUnit: 'hour' }, '2026-12-18').budget).toBeUndefined();
    expect(checkTask({ ...task, budget: '300', budgetUnit: 'day' }, '2026-12-18').budget).toBeUndefined();
  });
});
