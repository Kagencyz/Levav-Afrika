// PDR-0056: one row for each employer with several open jobs. Swipe on a phone, or use the arrows.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { t } from '@/copy';
import { formatDate, locationLabel, postedLabel } from '@/components/jobs/jobUi';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';

export type EmployerRowData = inferRouterOutputs<AppRouter>['jobs']['employerRows'][number];

const arrow = 'grid h-11 w-11 place-items-center rounded-full border border-ink/25 text-ink transition-colors hover:border-ink disabled:opacity-30 disabled:hover:border-ink/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper';

function EmployerRow({ row }: { row: EmployerRowData }) {
  const list = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: false });
  const measure = useCallback(() => {
    const el = list.current;
    if (el) setEnds({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 });
  }, []);
  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  const move = (direction: 1 | -1) => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.current?.scrollBy({ left: direction * list.current.clientWidth * 0.8, behavior: calm ? 'auto' : 'smooth' });
  };
  return (
    <section aria-label={row.name}>
      <div className="flex items-center gap-4">
        <EmployerLogo name={row.name} className="h-14 w-14" />
        <div className="min-w-0 flex-1">
          <h3 className="font-display text-xl font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-2xl">{row.name}</h3>
          <Link to={`/opportunities?q=${encodeURIComponent(row.name)}`} className="inline-flex min-h-11 items-center text-sm font-medium text-copper-deep underline decoration-copper-deep/30 underline-offset-4 hover:decoration-copper-deep">
            {t('landing.employers.row.all', { count: row.open })}<span className="sr-only">: {row.name}</span>
          </Link>
        </div>
        {!(ends.start && ends.end) && (
          <div className="hidden gap-2 sm:flex">
            <button type="button" className={arrow} disabled={ends.start} aria-label={t('landing.employers.row.back', { employer: row.name })} onClick={() => move(-1)}><ArrowLeft size={18} aria-hidden="true" /></button>
            <button type="button" className={arrow} disabled={ends.end} aria-label={t('landing.employers.row.next', { employer: row.name })} onClick={() => move(1)}><ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <ul ref={list} onScroll={measure} className="-mx-5 mt-4 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] sm:-mx-1 sm:scroll-px-1 sm:gap-4 sm:px-1 [&::-webkit-scrollbar]:hidden">
        {row.jobs.map((job) => (
          <li key={job.id} className="w-[76%] max-w-[19rem] shrink-0 snap-start sm:w-[19rem]">
            <Link to={`/jobs/${job.id}`} className="group flex h-full min-h-[11rem] flex-col rounded-2xl bg-white p-5 transition-shadow duration-300 hover:shadow-[0_16px_36px_-22px_rgba(20,18,15,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-copper">
              <span className="line-clamp-3 font-display text-lg font-semibold leading-snug tracking-[-0.02em] [overflow-wrap:anywhere] group-hover:text-copper-deep">{job.title}</span>
              <span className="mt-1 text-sm text-ink-muted">{locationLabel(job)}</span>
              <span className="mt-auto flex flex-wrap justify-between gap-x-3 pt-4 text-sm">
                <span className="text-ink-muted">{job.closesAt ? t('jobs.card.closes', { date: formatDate(job.closesAt) }) : postedLabel(job.publishedAt)}</span>
                {job.applyMethod === 'email' && <span className="font-medium text-malachite">{t('jobs.detail.apply.email')}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export const EmployerRows = ({ rows }: { rows: EmployerRowData[] }) => (
  <div className="mt-8 space-y-12">{rows.map((row) => <EmployerRow key={row.name} row={row} />)}</div>
);
