import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Loader2, Mail, Search, SlidersHorizontal, X } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import {
  EMPLOYMENT_TYPES,
  JOB_CATEGORIES,
  LISTING_LIFETIME_DAYS,
  POSTED_WITHIN_DAYS,
  SENIORITIES,
  WORK_MODES,
  ZAMBIA_PROVINCES,
} from '@api/lib/jobsCatalog';
import {
  Chip,
  JobCard,
  PageShell,
  StateMessage,
  fieldClass,
  label,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';

type Province = (typeof ZAMBIA_PROVINCES)[number];
type WorkMode = (typeof WORK_MODES)[number];
type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
type Seniority = (typeof SENIORITIES)[number];
type Category = (typeof JOB_CATEGORIES)[number];

function pick<T extends string>(values: string[], allowed: readonly T[]): T[] {
  return values.filter((value): value is T => (allowed as readonly string[]).includes(value));
}

/** Filters live in the URL so a search can be bookmarked or sent on WhatsApp. */
function useJobFilters() {
  const [params, setParams] = useSearchParams();

  const filters = useMemo(() => {
    const list = (key: string) => params.get(key)?.split(',').filter(Boolean) ?? [];
    const posted = Number(params.get('posted'));
    const minPay = Number(params.get('minPay'));
    const page = Number(params.get('page'));
    return {
      q: params.get('q') ?? '',
      provinces: pick<Province>(list('province'), ZAMBIA_PROVINCES),
      workModes: pick<WorkMode>(list('mode'), WORK_MODES),
      employmentTypes: pick<EmploymentType>(list('type'), EMPLOYMENT_TYPES),
      seniorities: pick<Seniority>(list('level'), SENIORITIES),
      categories: pick<Category>(list('field'), JOB_CATEGORIES),
      postedWithinDays: (POSTED_WITHIN_DAYS as readonly number[]).includes(posted) ? posted : undefined,
      minMonthlySalary: Number.isInteger(minPay) && minPay > 0 ? minPay : undefined,
      salaryDisclosedOnly: params.get('pay') === '1',
      applyOnLevavOnly: params.get('levav') === '1',
      sort: params.get('sort') === 'salary' ? ('salary' as const) : ('newest' as const),
      page: Number.isInteger(page) && page > 1 ? page : 1,
    };
  }, [params]);

  const update = (changes: Record<string, string | string[] | undefined>, resetPage = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      const serialised = Array.isArray(value) ? value.join(',') : value;
      if (serialised) next.set(key, serialised);
      else next.delete(key);
    }
    if (resetPage) next.delete('page');
    setParams(next, { replace: false });
  };

  const activeCount =
    filters.provinces.length + filters.workModes.length + filters.employmentTypes.length
    + filters.seniorities.length + filters.categories.length
    + (filters.postedWithinDays ? 1 : 0) + (filters.minMonthlySalary ? 1 : 0)
    + (filters.salaryDisclosedOnly ? 1 : 0) + (filters.applyOnLevavOnly ? 1 : 0);

  const clear = () => {
    const next = new URLSearchParams();
    if (filters.q) next.set('q', filters.q);
    setParams(next);
  };

  return { filters, update, activeCount, clear };
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
}

export default function Opportunities() {
  const { filters, update, activeCount, clear } = useJobFilters();
  const [query, setQuery] = useState(filters.q);
  const [panelOpen, setPanelOpen] = useState(false);

  const { q, ...rest } = filters;
  const search = trpc.jobs.search.useQuery(
    { ...rest, q: q || undefined },
    { placeholderData: (previous) => previous },
  );

  const data = search.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  const chosen = Object.entries({ field: filters.categories, type: filters.employmentTypes, province: filters.provinces }).filter(([, list]) => list.length === 1).map(([key, list]) => [key, list[0]!]);
  const alertQuery = chosen.length > 0 ? `?${new URLSearchParams(chosen)}` : '';

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    update({ q: query.trim() || undefined });
  };

  return (
    <PageShell>
      <header className="mb-8">
        <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-6xl">{t('jobs.search.title')}</h1>
        <p className="mt-3 max-w-2xl text-base text-ink/65">
          {t('jobs.search.subtitle', { days: LISTING_LIFETIME_DAYS })} {t('openToAll.line')}
        </p>

        <form onSubmit={onSubmit} role="search" className="mt-6 flex gap-2">
          <label htmlFor="job-search" className="sr-only">{t('jobs.search.placeholder')}</label>
          <div className="relative flex-1">
            <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink/65" />
            <input
              id="job-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('jobs.search.placeholder')}
              className={`${fieldClass} !bg-white pl-11`}
              maxLength={120}
              enterKeyHint="search"
            />
          </div>
          <button type="submit" className={primaryButton}>{t('jobs.search.action')}</button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={secondaryButton}
            aria-expanded={panelOpen}
            aria-controls="job-filters"
            onClick={() => setPanelOpen((open) => !open)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {t('jobs.search.filters')}{activeCount > 0 ? ` (${activeCount})` : ''}
          </button>
          {WORK_MODES.map((mode) => (
            <Chip
              key={mode}
              active={filters.workModes.includes(mode)}
              onClick={() => update({ mode: toggle(filters.workModes, mode) })}
            >
              {label('jobs.workMode', mode)}
            </Chip>
          ))}
          {activeCount > 0 && (
            <button type="button" onClick={clear} className="inline-flex min-h-10 items-center gap-1 px-2 text-sm text-ink/65 underline-offset-4 hover:text-ink hover:underline">
              <X size={14} aria-hidden="true" /> {t('jobs.search.clear')}
            </button>
          )}
        </div>

        {/* Carries what they chose, when it is one of each: an alert holds one field, type and province. */}
        <Link to={`/job-alerts${alertQuery}`} className="mt-3 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline decoration-copper-deep/30 underline-offset-[6px] hover:decoration-copper-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper">
          <Mail size={18} aria-hidden="true" /> {t('jobAlerts.entry')}
        </Link>

        {panelOpen && (
          <div id="job-filters" className="mt-4 grid gap-6 rounded-2xl border border-rule bg-ink/[0.02] p-5 sm:grid-cols-2">
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink/80">{t('jobs.filter.type')}</legend>
              <div className="flex flex-wrap gap-2">
                {EMPLOYMENT_TYPES.map((type) => (
                  <Chip key={type} active={filters.employmentTypes.includes(type)} onClick={() => update({ type: toggle(filters.employmentTypes, type) })}>
                    {label('jobs.type', type)}
                  </Chip>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-medium text-ink/80">{t('jobs.filter.seniority')}</legend>
              <div className="flex flex-wrap gap-2">
                {SENIORITIES.map((level) => (
                  <Chip key={level} active={filters.seniorities.includes(level)} onClick={() => update({ level: toggle(filters.seniorities, level) })}>
                    {label('jobs.seniority', level)}
                  </Chip>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="filter-province" className="mb-2 block text-sm font-medium text-ink/80">{t('jobs.filter.province')}</label>
              <select
                id="filter-province"
                className={fieldClass}
                value={filters.provinces[0] ?? ''}
                onChange={(event) => update({ province: event.target.value || undefined })}
              >
                <option value="">{t('jobs.form.select')}</option>
                {ZAMBIA_PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="filter-field" className="mb-2 block text-sm font-medium text-ink/80">{t('jobs.filter.category')}</label>
              <select
                id="filter-field"
                className={fieldClass}
                value={filters.categories[0] ?? ''}
                onChange={(event) => update({ field: event.target.value || undefined })}
              >
                <option value="">{t('jobs.form.select')}</option>
                {JOB_CATEGORIES.map((category) => <option key={category} value={category}>{label('jobs.category', category)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="filter-posted" className="mb-2 block text-sm font-medium text-ink/80">{t('jobs.filter.posted')}</label>
              <select
                id="filter-posted"
                className={fieldClass}
                value={filters.postedWithinDays ?? ''}
                onChange={(event) => update({ posted: event.target.value || undefined })}
              >
                <option value="">{t('jobs.filter.posted.any')}</option>
                {POSTED_WITHIN_DAYS.map((days) => (
                  <option key={days} value={days}>
                    {days === 1 ? t('jobs.filter.posted.day') : t('jobs.filter.posted.days', { days })}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="filter-pay" className="mb-2 block text-sm font-medium text-ink/80">{t('jobs.filter.salary')}</label>
              <input
                id="filter-pay"
                type="number"
                inputMode="numeric"
                min={0}
                step={500}
                className={fieldClass}
                defaultValue={filters.minMonthlySalary ?? ''}
                onBlur={(event) => update({ minPay: event.target.value && Number(event.target.value) > 0 ? event.target.value : undefined })}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Chip active={filters.salaryDisclosedOnly} onClick={() => update({ pay: filters.salaryDisclosedOnly ? undefined : '1' })}>
                {t('jobs.filter.salaryDisclosed')}
              </Chip>
              <Chip active={filters.applyOnLevavOnly} onClick={() => update({ levav: filters.applyOnLevavOnly ? undefined : '1' })}>
                {t('jobs.filter.applyOnLevav')}
              </Chip>
            </div>
            <div className="sm:col-span-2">
              <button type="button" className={primaryButton} onClick={() => setPanelOpen(false)}>
                {t('jobs.search.filters.apply')}
              </button>
            </div>
          </div>
        )}
      </header>

      {search.isError && !data && (
        <StateMessage
          title={t('jobs.search.error')}
          action={<button type="button" className={secondaryButton} onClick={() => search.refetch()}>{t('global.action.retry')}</button>}
        />
      )}

      {search.isLoading && (
        <div className="flex justify-center py-20" role="status">
          <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
          <span className="sr-only">{t('global.state.loading')}</span>
        </div>
      )}

      {data && (
        <>
          {data.featured.length > 0 && (
            <section aria-labelledby="featured-heading" className="mb-8">
              <h2 id="featured-heading" className="text-sm font-semibold uppercase tracking-wide text-[#8A4316]">{t('jobs.search.featured')}</h2>
              <p className="mb-3 mt-1 text-xs text-ink/65">{t('jobs.search.featured.note')}</p>
              <div className="grid gap-3">
                {data.featured.map((job) => <JobCard key={`f-${job.id}`} job={job} featured />)}
              </div>
            </section>
          )}

          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-ink/65" aria-live="polite">
              {data.total === 1 ? t('jobs.search.results.one') : t('jobs.search.results', { count: data.total.toLocaleString('en-ZM') })}
              {search.isFetching && <Loader2 size={14} className="ml-2 inline animate-spin" aria-hidden="true" />}
            </p>
            <label className="flex items-center gap-2 text-sm text-ink/65">
              {t('jobs.search.sort')}
              <select
                className="rounded-lg border border-rule bg-paper px-3 py-2 text-ink"
                value={filters.sort}
                onChange={(event) => update({ sort: event.target.value === 'salary' ? 'salary' : undefined })}
              >
                <option value="newest">{t('jobs.search.sort.newest')}</option>
                <option value="salary">{t('jobs.search.sort.salary')}</option>
              </select>
            </label>
          </div>

          {data.items.length === 0 ? (
            <StateMessage
              title={t('jobs.search.empty.title')}
              body={t('jobs.search.empty.body')}
              action={activeCount > 0 ? <button type="button" className={secondaryButton} onClick={clear}>{t('jobs.search.clear')}</button> : undefined}
            />
          ) : (
            <div className="flow-list grid gap-3">
              {data.items.map((job) => <JobCard key={job.id} job={job} />)}
            </div>
          )}

          {pages > 1 && (
            <nav aria-label={t('jobs.search.page', { page: data.page, pages })} className="mt-8 flex items-center justify-center gap-3">
              <button
                type="button"
                className={secondaryButton}
                disabled={data.page <= 1}
                onClick={() => { update({ page: String(data.page - 1) }, false); window.scrollTo(0, 0); }}
              >
                {t('jobs.search.previous')}
              </button>
              <span className="text-sm text-ink/65">{t('jobs.search.page', { page: data.page, pages })}</span>
              <button
                type="button"
                className={secondaryButton}
                disabled={data.page >= pages}
                onClick={() => { update({ page: String(data.page + 1) }, false); window.scrollTo(0, 0); }}
              >
                {t('jobs.search.next')}
              </button>
            </nav>
          )}
        </>
      )}
    </PageShell>
  );
}
