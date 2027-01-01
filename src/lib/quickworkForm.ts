/**
 * Client-side checks for the two QuickWork forms. They mirror the server's
 * zod rules in server/routes/quickwork.ts so a person sees which field is wrong
 * before anything is sent. The server still validates everything; these checks
 * only decide what to highlight.
 */
import { belowMinimum } from '@api/lib/quickworkAgreement';
import type { CopyKey } from '@/copy';

export type FieldErrors<K extends string> = Partial<Record<K, CopyKey>>;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const filled = (value: string, min = 2) => value.trim().length >= min;

function amountError(value: string): CopyKey | undefined {
  if (!value.trim()) return 'quickwork.field.required';
  const n = Number(value);
  // The server's rule, applied to the number the form will send.
  if (!Number.isFinite(n) || !(n > 0) || n > 1_000_000 || Math.round(n * 100) / 100 !== n) return 'quickwork.field.amount';
  return undefined;
}

function hoursError(value: string, required: boolean): CopyKey | undefined {
  if (!value.trim()) return required ? 'quickwork.field.required' : undefined;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 744 ? undefined : 'quickwork.field.hours';
}

/** A real date with a year from 2000 to 2100, as the server accepts. */
function dateError(value: string): CopyKey | undefined {
  if (!ISO.test(value)) return 'quickwork.field.date';
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  const real = parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
  return real && year >= 2000 && year <= 2100 ? undefined : 'quickwork.field.date';
}

/** Today's date in Lusaka, as the server compares it. */
export function lusakaToday(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lusaka', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** "Other" alone tells nobody anything, so the person says what it is. */
const detailMissing = (input: { category?: string; categoryDetail?: string }) => input.category === 'other' && !filled(input.categoryDetail ?? '');

export type ListingField = 'offer' | 'categoryDetail' | 'skills' | 'availableFrom' | 'rate' | 'minHours' | 'maxHours' | 'availableUntil' | 'where' | 'province' | `window${number}`;

export function checkListing(input: {
  offer: string;
  category?: string;
  categoryDetail?: string;
  skills: string;
  rate: string;
  minHours: string;
  maxHours: string;
  availableFrom: string;
  availableUntil: string;
  onSite: boolean;
  remote: boolean;
  province: string;
  windows: { from: string; to: string }[];
}): FieldErrors<ListingField> {
  const errors: FieldErrors<ListingField> = {};
  if (!filled(input.offer)) errors.offer = 'quickwork.field.required';
  if (detailMissing(input)) errors.categoryDetail = 'quickwork.field.categoryDetail';
  const skills = input.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
  if (skills.length > 12 || skills.some((skill) => skill.length > 60)) errors.skills = 'quickwork.field.skills';
  input.windows.forEach((window, index) => {
    if (!TIME.test(window.from) || !TIME.test(window.to)) errors[`window${index}`] = 'quickwork.field.required';
    else if (window.from >= window.to) errors[`window${index}`] = 'quickwork.field.timeOrder';
  });
  const rate = amountError(input.rate);
  if (rate) errors.rate = rate;
  const min = hoursError(input.minHours, false);
  const max = hoursError(input.maxHours, false);
  if (min) errors.minHours = min;
  if (max) errors.maxHours = max;
  if (!min && !max && input.minHours && input.maxHours && Number(input.maxHours) < Number(input.minHours)) errors.maxHours = 'quickwork.field.hoursOrder';
  const fromError = input.availableFrom ? dateError(input.availableFrom) : undefined;
  const untilError = input.availableUntil ? dateError(input.availableUntil) : undefined;
  if (fromError) errors.availableFrom = fromError;
  if (untilError) errors.availableUntil = untilError;
  if (!fromError && !untilError && input.availableFrom && input.availableUntil && input.availableUntil < input.availableFrom) errors.availableUntil = 'quickwork.field.dateOrder';
  if (!input.onSite && !input.remote) errors.where = 'quickwork.field.where';
  else if (input.onSite && !input.province) errors.province = 'quickwork.field.provinceOnSite';
  return errors;
}

export type TaskField = 'title' | 'details' | 'doneMeans' | 'categoryDetail' | 'province' | 'startsOn' | 'hours' | 'budget';

export function checkTask(
  input: { title: string; details: string; doneMeans: string; category?: string; categoryDetail?: string; province: string; remote: boolean; startsOn: string; hours: string; budget: string; budgetUnit?: 'hour' | 'day' | 'job' },
  today = lusakaToday(),
): FieldErrors<TaskField> {
  const errors: FieldErrors<TaskField> = {};
  if (!filled(input.title)) errors.title = 'quickwork.field.required';
  if (!input.details.trim()) errors.details = 'quickwork.field.required';
  else if (!filled(input.details, 20)) errors.details = 'quickwork.field.details';
  if (!input.doneMeans.trim()) errors.doneMeans = 'quickwork.field.required';
  else if (!filled(input.doneMeans, 10)) errors.doneMeans = 'quickwork.field.doneMeans';
  if (detailMissing(input)) errors.categoryDetail = 'quickwork.field.categoryDetail';
  if (!input.remote && !input.province) errors.province = 'quickwork.field.provinceTask';
  if (!input.startsOn) errors.startsOn = 'quickwork.field.required';
  else if (dateError(input.startsOn)) errors.startsOn = 'quickwork.field.date';
  else if (input.startsOn < today) errors.startsOn = 'quickwork.field.pastDate';
  const hours = hoursError(input.hours, true);
  if (hours) errors.hours = hours;
  const budget = amountError(input.budget);
  if (budget) errors.budget = budget;
  else if (input.budgetUnit && !hours && belowMinimum(Number(input.budget), input.budgetUnit, Number(input.hours))) errors.budget = 'quickwork.error.QW_TASK_MIN';
  return errors;
}

/** The first key with an error, in the order the fields appear on the page. */
export function firstError<K extends string>(errors: FieldErrors<K>, order: readonly K[]): K | undefined {
  return order.find((key) => errors[key]) ?? (Object.keys(errors)[0] as K | undefined);
}
