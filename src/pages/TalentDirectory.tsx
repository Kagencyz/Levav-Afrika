// WP-0701 Be found: vetted talent search for verified employers (PDR-0021).
// The server decides who may search; this page explains each state honestly.
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { Loader2, MapPin, Search } from 'lucide-react';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { trpc } from '@/providers/trpc';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { DescribeWho } from '@/components/talent/DescribeWho';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { SENIORITIES, ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { TALENT_AVAILABILITY, TALENT_LANGUAGES } from '@api/lib/talentCatalog';
import {
  Chip,
  PageShell,
  StateMessage,
  errorMessage,
  fieldClass,
  formatDate,
  formatMoney,
  label,
  primaryButton,
  secondaryButton,
} from '@/components/jobs/jobUi';

type Province = (typeof ZAMBIA_PROVINCES)[number];
type Seniority = (typeof SENIORITIES)[number];
type Availability = (typeof TALENT_AVAILABILITY)[number];
type Language = (typeof TALENT_LANGUAGES)[number];

function list<T extends string>(params: URLSearchParams, key: string, allowed: readonly T[]): T[] {
  return params.getAll(key).filter((v): v is T => (allowed as readonly string[]).includes(v));
}

function Gate() {
  const { isAuthenticated, user } = useAuth();
  const context = trpc.jobs.employerContext.useQuery(undefined, { enabled: isAuthenticated && user?.role !== 'admin' });

  if (!isAuthenticated) {
    return (
      <StateMessage
        title={t('talent.gate.signin.title')}
        body={t('talent.gate.signin.body')}
        action={(
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/auth" className={primaryButton}>{t('talent.gate.signin.action')}</Link>
            <Link to="/profile/create" className={secondaryButton}>{t('talent.gate.profile.action')}</Link>
          </div>
        )}
      />
    );
  }
  if (context.isLoading) return null;
  const membership = context.data?.membership;
  if (!membership) {
    return (
      <StateMessage
        title={t('talent.gate.noorg.title')}
        body={t('talent.gate.noorg.body')}
        action={(
          <div className="flex flex-wrap justify-center gap-2">
            <Link to="/employers" className={primaryButton}>{t('talent.gate.noorg.action')}</Link>
            <Link to="/profile/create" className={secondaryButton}>{t('talent.gate.profile.action')}</Link>
          </div>
        )}
      />
    );
  }
  if (membership.verificationStatus === 'rejected') {
    return (
      <StateMessage
        title={t('talent.gate.rejected.title', { org: membership.organizationName })}
        body={t('talent.gate.rejected.body')}
        action={<Link to="/contact" className={secondaryButton}>{t('talent.gate.contact')}</Link>}
      />
    );
  }
  return (
    <StateMessage
      title={t('talent.gate.pending.title', { org: membership.organizationName })}
      body={t('talent.gate.pending.body')}
      action={<Link to="/employer/jobs" className={secondaryButton}>{t('jobs.employer.title')}</Link>}
    />
  );
}

export default function TalentDirectory() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const provinces = list<Province>(params, 'province', ZAMBIA_PROVINCES);
  const seniorities = list<Seniority>(params, 'level', SENIORITIES);
  const availability = list<Availability>(params, 'available', TALENT_AVAILABILITY);
  const languages = list<Language>(params, 'lang', TALENT_LANGUAGES);
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  const search = trpc.talent.search.useQuery(
    { q: q || undefined, provinces, seniorities, availability, languages, page },
    { enabled: isAuthenticated, retry: false, placeholderData: (previous) => previous },
  );

  useEffect(() => {
    const previous = document.title;
    document.title = `${t('talent.search.title')} · Levav`;
    return () => { document.title = previous; };
  }, []);

  const update = (mutate: (next: URLSearchParams) => void) => {
    const next = new URLSearchParams(params);
    mutate(next);
    next.delete('page');
    setParams(next, { replace: true });
  };
  const toggle = (key: string, value: string) => update((next) => {
    const values = next.getAll(key);
    next.delete(key);
    (values.includes(value) ? values.filter((v) => v !== value) : [...values, value]).forEach((v) => next.append(key, v));
  });
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    update((next) => (draft.trim() ? next.set('q', draft.trim()) : next.delete('q')));
  };

  const forbidden = search.error?.data?.code === 'FORBIDDEN';
  const data = search.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const hasFilters = Boolean(q || provinces.length || seniorities.length || availability.length || languages.length);

  return (
    <PageShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl text-ink sm:text-5xl">{t('talent.search.title')}</h1>
          <p className="mt-3 max-w-2xl text-ink/75">{t('talent.search.subtitle')}</p>
        </div>
        {data && <Link to="/talent/requests" className={secondaryButton}>{t('talent.search.requests')}</Link>}
      </div>

      <div className="mt-8">
        {authLoading || (isAuthenticated && search.isLoading) ? (
          <div className="flex justify-center py-20" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
            <span className="sr-only">{t('global.state.loading')}</span>
          </div>
        ) : !isAuthenticated || forbidden ? (
          <Gate />
        ) : search.isError && !data ? (
          <StateMessage title={t('talent.search.error')} body={errorMessage(search.error)} />
        ) : (
          <>
            <DescribeWho />
            <form role="search" onSubmit={onSubmit} className="flex gap-2">
              <label htmlFor="ts-q" className="sr-only">{t('talent.search.placeholder')}</label>
              <input id="ts-q" type="search" className={fieldClass} placeholder={t('talent.search.placeholder')} value={draft} maxLength={120} onChange={(e) => setDraft(e.target.value)} />
              <button type="submit" className={primaryButton} aria-label={t('jobs.search.action')}>
                <Search size={16} aria-hidden="true" /> <span className="hidden sm:inline">{t('jobs.search.action')}</span>
              </button>
            </form>

            <div className="mt-6 space-y-4">
              <FilterRow title={t('jobs.filter.province')}>
                {ZAMBIA_PROVINCES.map((p) => <Chip key={p} active={provinces.includes(p)} onClick={() => toggle('province', p)}>{p}</Chip>)}
              </FilterRow>
              <FilterRow title={t('talent.filter.availability')}>
                {TALENT_AVAILABILITY.filter((a) => a !== 'not_looking').map((a) => (
                  <Chip key={a} active={availability.includes(a)} onClick={() => toggle('available', a)}>{label('talent.availability', a)}</Chip>
                ))}
              </FilterRow>
              <FilterRow title={t('jobs.filter.seniority')}>
                {SENIORITIES.map((s) => <Chip key={s} active={seniorities.includes(s)} onClick={() => toggle('level', s)}>{label('jobs.seniority', s)}</Chip>)}
              </FilterRow>
              <FilterRow title={t('talent.filter.languages')}>
                {TALENT_LANGUAGES.map((l) => <Chip key={l} active={languages.includes(l)} onClick={() => toggle('lang', l)}>{l}</Chip>)}
              </FilterRow>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-rule pt-6">
              <p className="text-sm text-ink/75" aria-live="polite">
                {data?.total === 1 ? t('talent.search.results.one') : t('talent.search.results', { count: data?.total ?? 0 })}
              </p>
              {hasFilters && (
                <button type="button" className="min-h-11 text-sm text-[#8A4316] underline underline-offset-4" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
                  {t('jobs.search.clear')}
                </button>
              )}
            </div>

            {data?.items.length === 0 ? (
              <div className="mt-6"><StateMessage title={t('talent.search.empty.title')} body={t('talent.search.empty.body')} /></div>
            ) : (
              <ul className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {data?.items.map((person) => (
                  <li key={person.id}>
                    <Link to={`/talent/${person.id}`} className="block h-full rounded-2xl border border-rule bg-ink/[0.02] p-5 transition-colors hover:border-[#A8541F]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex min-w-0 max-w-full items-center gap-3">
                          <PersonPhoto name={person.name} photoUrl={person.photoUrl} />
                          <p className="min-w-0 break-words font-display text-lg text-ink">{person.name}</p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold text-[#0E5A47]">
                          <CheckedSeal size={24} /> {t('talent.view.vetted')}
                        </span>
                      </div>
                      {person.headline && <p className="mt-1 text-sm text-ink/80">{person.headline}</p>}
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink/65">
                        <span className="inline-flex items-center gap-1"><MapPin size={12} aria-hidden="true" />{[person.town, person.province].filter(Boolean).join(', ')}</span>
                        {person.availability && <span>{label('talent.availability', person.availability)}</span>}
                        {person.seniority && <span>{label('jobs.seniority', person.seniority)}</span>}
                        {person.expectedPayMin != null && <span>{t('talent.card.pay', { amount: formatMoney(person.expectedPayMin) })}</span>}
                      </p>
                      {(person.skills ?? []).length > 0 && (
                        <p className="mt-3 line-clamp-2 text-sm text-ink/75">{(person.skills ?? []).slice(0, 8).join(' · ')}</p>
                      )}
                      <p className="mt-3 text-xs text-ink/65">{formatDate(person.updatedAt)}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {pages > 1 && (
              <nav className="mt-8 flex items-center justify-between gap-3" aria-label={t('jobs.search.page', { page, pages })}>
                <button type="button" className={secondaryButton} disabled={page <= 1} onClick={() => setParams((p) => { p.set('page', String(page - 1)); return p; })}>{t('jobs.search.previous')}</button>
                <span className="text-sm text-ink/65">{t('jobs.search.page', { page, pages })}</span>
                <button type="button" className={secondaryButton} disabled={page >= pages} onClick={() => setParams((p) => { p.set('page', String(page + 1)); return p; })}>{t('jobs.search.next')}</button>
              </nav>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}

function FilterRow({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-xs font-medium uppercase tracking-wide text-ink/65">{title}</legend>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">{children}</div>
    </fieldset>
  );
}
