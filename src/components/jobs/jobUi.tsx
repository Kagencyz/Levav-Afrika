import { Link } from 'react-router';
import { BadgeCheck, Building2, MapPin, Star } from 'lucide-react';
import { t, type CopyKey } from '@/copy';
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
  return [job.city, job.province].filter(Boolean).join(', ') || job.country;
}

export const fieldClass =
  'w-full rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 py-3 text-base text-white placeholder:text-white/30 outline-none transition-colors focus:border-[#C6FF34] focus-visible:ring-2 focus-visible:ring-[#C6FF34]/30';
export const primaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#C6FF34] px-5 py-3 text-sm font-semibold text-black transition-colors hover:bg-[#d4ff66] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF34] focus-visible:ring-offset-2 focus-visible:ring-offset-black disabled:cursor-not-allowed disabled:opacity-50';
export const secondaryButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/[0.14] bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.08] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF34] disabled:cursor-not-allowed disabled:opacity-50';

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
        'min-h-10 whitespace-nowrap rounded-full border px-4 py-2 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF34]',
        active
          ? 'border-[#C6FF34] bg-[#C6FF34] font-medium text-black'
          : 'border-white/[0.12] bg-white/[0.04] text-white/70 hover:bg-white/[0.08] hover:text-white',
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

export function JobCard({ job, featured = false }: { job: JobCardData; featured?: boolean }) {
  const salary = formatSalary(job);
  return (
    <Link
      to={`/jobs/${job.id}`}
      className={cn(
        'group block rounded-2xl border p-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C6FF34]',
        featured
          ? 'border-[#C6FF34]/40 bg-[#C6FF34]/[0.04] hover:border-[#C6FF34]/70'
          : 'border-white/[0.08] bg-white/[0.02] hover:border-white/[0.2] hover:bg-white/[0.04]',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          {featured && (
            <span className="mb-2 inline-flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[#C6FF34]">
              <Star size={12} aria-hidden="true" /> {t('jobs.search.featured')}
            </span>
          )}
          <h3 className="font-display text-lg leading-snug text-white group-hover:text-[#C6FF34]">{job.title}</h3>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-white/60">
            <span className="inline-flex items-center gap-1">
              <Building2 size={14} aria-hidden="true" /> {job.employerName}
            </span>
            {job.employerVerified && (
              <span className="inline-flex items-center gap-1 text-[#C6FF34]">
                <BadgeCheck size={14} aria-hidden="true" /> {t('jobs.card.verified')}
              </span>
            )}
            {job.source === 'curated' && job.sourceName && (
              <span className="text-white/40">{t('jobs.card.curated', { source: job.sourceName })}</span>
            )}
          </p>
        </div>
      </div>

      <p className="mt-3 text-base font-medium text-white/90">
        {salary ?? <span className="font-normal text-white/40">{t('jobs.card.salary.notStated')}</span>}
      </p>

      <div className="mt-3 flex flex-wrap gap-2 text-xs text-white/60">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] px-2.5 py-1">
          <MapPin size={12} aria-hidden="true" /> {locationLabel(job)}
        </span>
        <span className="rounded-full bg-white/[0.06] px-2.5 py-1">{label('jobs.workMode', job.workMode)}</span>
        <span className="rounded-full bg-white/[0.06] px-2.5 py-1">{label('jobs.type', job.employmentType)}</span>
        <span className="rounded-full bg-white/[0.06] px-2.5 py-1">{label('jobs.seniority', job.seniority)}</span>
        {job.applyMethod === 'levav' && (
          <span className="rounded-full border border-[#C6FF34]/30 px-2.5 py-1 text-[#C6FF34]">{t('jobs.card.applyOnLevav')}</span>
        )}
      </div>

      <p className="mt-3 text-xs text-white/40">
        {postedLabel(job.publishedAt)}
        {job.closesAt ? ` · ${t('jobs.card.closes', { date: formatDate(job.closesAt) })}` : ''}
      </p>
    </Link>
  );
}

export function PageShell({ children, narrow = false }: { children: React.ReactNode; narrow?: boolean }) {
  return (
    <main className="min-h-screen bg-black pb-24 pt-24 sm:pt-28">
      <div className={cn('mx-auto px-4 sm:px-6', narrow ? 'max-w-3xl' : 'max-w-5xl')}>{children}</div>
    </main>
  );
}

export function StateMessage({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-6 py-14 text-center">
      <p className="font-display text-xl text-white">{title}</p>
      {body && <p className="mx-auto mt-2 max-w-md text-sm text-white/50">{body}</p>}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}

export function errorMessage(error: unknown): string {
  const message = (error as { message?: string } | null)?.message;
  if (!message) return t('global.error.generic.title');
  // zod issue arrays arrive JSON-encoded from tRPC; show the first human message.
  try {
    const parsed = JSON.parse(message) as Array<{ message?: string }>;
    if (Array.isArray(parsed) && parsed[0]?.message) return parsed[0].message;
  } catch {
    /* plain message */
  }
  return message;
}
