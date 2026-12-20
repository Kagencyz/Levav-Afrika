import { Link } from 'react-router';
import { BadgeCheck, Building2, MapPin, Star } from 'lucide-react';
import { locales, t, type CopyKey } from '@/copy';
import { cn } from '@/lib/utils';

/** Dynamic dictionary lookup for enum-backed labels (keys exist in §18). */
export function label(prefix: string, value: string | null | undefined): string {
  if (!value) return '';
  return t(`${prefix}.${value}` as CopyKey);
}

const amount = new Intl.NumberFormat('en-ZM', { maximumFractionDigits: 0 });

export function formatMoney(value: number, currency = 'ZMW') {
  return currency === 'ZMW' ? `K${amount.format(value)}` : `${currency} ${amount.format(value)}`;
}

export function formatSalary(job: {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryPeriod: string | null;
}): string | null {
  const { salaryMin: min, salaryMax: max, salaryCurrency: currency } = job;
  if (min === null && max === null) return null;
  const range = min !== null && max !== null && min !== max
    ? `${formatMoney(min, currency)} – ${formatMoney(max, currency)}`
    : formatMoney((min ?? max) as number, currency);
  return `${range} ${label('jobs.period', job.salaryPeriod)}`.trim();
}

export function formatDate(value: Date | string | null | undefined) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function postedLabel(publishedAt: Date | string | null) {
  if (!publishedAt) return '';
  const days = Math.floor((Date.now() - new Date(publishedAt).getTime()) / 86_400_000);
  if (days <= 0) return t('jobs.card.posted.today');
  if (days === 1) return t('jobs.card.posted.one');
  return t('jobs.card.posted.days', { days });
}

export function locationLabel(job: { city: string | null; province: string | null; country: string }) {
  // "Lusaka, Lusaka" names one place twice: show the city only when it differs from the province.
  const city = job.city && job.province && job.city.trim().toLowerCase() === job.province.trim().toLowerCase() ? null : job.city;
  return [city, job.province].filter(Boolean).join(', ') || job.country;
}

export const fieldClass =
  'w-full rounded-xl border border-rule bg-ink/[0.04] px-4 py-3 text-base text-ink placeholder:text-ink/65 outline-none transition-colors focus:border-[#A8541F] focus-visible:ring-2 focus-visible:ring-[#A8541F]/30';
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#A8541F] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#8A4316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';
export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-ink/[0.14] bg-ink/[0.04] px-4 py-2.5 text-sm font-medium text-ink/80 transition-colors hover:bg-ink/[0.08] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50';

export function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'min-h-11 shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]',
        active
          ? 'border-[#A8541F] bg-[#A8541F] font-medium text-white'
          : 'border-rule bg-ink/[0.04] text-ink/70 hover:bg-ink/[0.08] hover:text-ink',
      )}
    >
      {children}
    </button>
  );
}

export interface JobCardData {
  id: string;
  title: string;
  employerName: string;
  source: 'employer' | 'curated';
  sourceName: string | null;
  employmentType: string;
  workMode: string;
  seniority: string;
  province: string | null;
  city: string | null;
  country: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryPeriod: string | null;
  applyMethod: string;
  publishedAt: Date | string | null;
  closesAt: Date | string | null;
  employerVerified: boolean;
}

/** `bare` drops the card's own border, for a card that sits inside another panel (Your matches). */
export function JobCard({ job, featured = false, bare = false }: { job: JobCardData; featured?: boolean; bare?: boolean }) {
  const salary = formatSalary(job);
  return (
    <Link
      to={`/jobs/${job.id}`}
      className={cn(
        'group block rounded-2xl border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]',
        bare
          ? 'rounded-b-none border-0 border-b border-rule hover:bg-ink/[0.03]'
          : featured
            ? 'border-[#A8541F]/40 bg-[#A8541F]/[0.04] hover:border-[#A8541F]/70'
            : 'border-rule bg-ink/[0.02] hover:border-ink/[0.2] hover:bg-ink/[0.04]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {featured && (
            <span className="mb-2 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#8A4316]">
              <Star size={12} aria-hidden="true" /> {t('jobs.search.featured')}
            </span>
          )}
          <h3 className="font-display text-lg leading-snug text-ink group-hover:text-[#8A4316]">{job.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink/65">
            <span className="inline-flex items-center gap-1">
              <Building2 size={14} aria-hidden="true" /> {job.employerName}
            </span>
            {job.employerVerified && (
              <span className="inline-flex items-center gap-1 text-[#8A4316]">
                <BadgeCheck size={14} aria-hidden="true" /> {t('jobs.card.verified')}
              </span>
            )}
            {job.source === 'curated' && job.sourceName && (
              <span className="text-ink/65">{t('jobs.card.curated', { source: job.sourceName })}</span>
            )}
          </p>
        </div>
      </div>

      <p className="mt-3 text-base font-medium text-ink/90">
        {salary ?? <span className="font-normal text-ink/65">{t('jobs.card.salary.notStated')}</span>}
      </p>

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink/65">
        <span className="inline-flex items-center gap-1 rounded-full bg-ink/[0.06] px-2.5 py-1">
          <MapPin size={12} aria-hidden="true" /> {locationLabel(job)}
        </span>
        <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{label('jobs.workMode', job.workMode)}</span>
        <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{label('jobs.type', job.employmentType)}</span>
        <span className="rounded-full bg-ink/[0.06] px-2.5 py-1">{label('jobs.seniority', job.seniority)}</span>
        {job.applyMethod === 'levav' && (
          <span className="rounded-full border border-[#A8541F]/30 px-2.5 py-1 text-[#8A4316]">{t('jobs.card.applyOnLevav')}</span>
        )}
      </div>

      <p className="mt-3 text-xs text-ink/65">
        {postedLabel(job.publishedAt)}
        {job.closesAt ? ` · ${t('jobs.card.closes', { date: formatDate(job.closesAt) })}` : ''}
      </p>
    </Link>
  );
}

export function PageShell({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <main className="min-h-screen bg-paper pb-24 pt-24 sm:pt-28">
      <div className={cn('mx-auto px-4 sm:px-6', narrow ? 'max-w-3xl' : 'max-w-5xl')}>{children}</div>
    </main>
  );
}

export function StateMessage({
  title,
  body,
  action,
  heading = false,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
  /** Render the title as the page's h1, for pages whose only content is this state. */
  heading?: boolean;
}) {
  const Title = heading ? 'h1' : 'p';
  return (
    <div className="rounded-2xl border border-rule bg-ink/[0.02] px-6 py-14 text-center">
      <Title className="font-display text-xl text-ink">{title}</Title>
      {body && <p className="mx-auto mt-2 max-w-md text-sm text-ink/65">{body}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

/** Stable server error codes (PDR-0021) map to approved copy in §20. */
function codedMessage(message: string): string | null {
  if (!/^[A-Z][A-Z_]+$/.test(message)) return null;
  const key = `jobs.error.${message}`;
  return key in locales['en-ZM'] ? t(key as CopyKey) : null;
}

export function errorMessage(error: unknown): string {
  const message = (error as { message?: string } | null)?.message;
  if (!message) return t('global.error.generic.title');
  // Never show the raw refusal code; the screen offers the confirmation itself.
  if (message === 'AGE_CONFIRMATION_REQUIRED') return t('age.title');
  const coded = codedMessage(message);
  if (coded) return coded;
  // zod issue arrays arrive JSON-encoded from tRPC; show the first human message.
  try {
    const parsed = JSON.parse(message) as Array<{ message?: string }>;
    if (Array.isArray(parsed) && parsed[0]?.message) return codedMessage(parsed[0].message) ?? parsed[0].message;
  } catch {
    /* plain message */
  }
  return message;
}
