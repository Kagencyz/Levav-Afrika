/** How QuickWork writes money and types of work, the same on every screen. */
import { label } from '@/components/jobs/jobUi';
import { t, type CopyKey } from '@/copy';

const whole = new Intl.NumberFormat('en-ZM', { maximumFractionDigits: 0 });
const withNgwee = new Intl.NumberFormat('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** K1,200 or K1,200.50: whole kwacha without decimals, otherwise always two. */
export const money = (ngwee: number) => (ngwee % 100 === 0 ? whole : withNgwee).format(ngwee / 100);
export const rateLabel = (ngwee: number, unit: 'hour' | 'day' | 'job') => t(`quickwork.rate.${unit}` as CopyKey, { amount: money(ngwee) });
/** The type of work, or the person's own words for it when the type is "other" (PDR-0068). */
export const kindOf = (row: { category: string; categoryDetail: string | null }) => (row.category === 'other' && row.categoryDetail) || label('jobs.category', row.category);
