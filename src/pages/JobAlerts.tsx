// PDR-0059: new jobs by email. No account needed; the address confirms itself from the first email.
import { LegalLink } from '@/components/LegalPage';
import { useId, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { EMPLOYMENT_TYPES, JOB_CATEGORIES, ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { AlertPanel, FrequencyChoice, alertError, selectClass, type Frequency } from '@/components/jobs/alertUi';
import { PageShell, fieldClass, label } from '@/components/jobs/jobUi';

/** Only a value the list offers; anything else in the address means "all". */
const known = <T extends string>(value: string | null, options: readonly T[]): T | '' => options.find((option) => option === value) ?? '';

export default function JobAlerts() {
  const [params] = useSearchParams();
  const { user } = useAuth();
  const id = useId();
  const [category, setCategory] = useState(() => known(params.get('field'), JOB_CATEGORIES));
  const [type, setType] = useState(() => known(params.get('type'), EMPLOYMENT_TYPES));
  const [province, setProvince] = useState(() => known(params.get('province'), ZAMBIA_PROVINCES));
  const [frequency, setFrequency] = useState<Frequency>('weekly');
  const [typed, setTyped] = useState<string | null>(null);
  const [website, setWebsite] = useState('');
  const [badEmail, setBadEmail] = useState(false);
  const email = typed ?? user?.email ?? '';
  const available = trpc.jobAlerts.available.useQuery(undefined, { staleTime: 5 * 60_000 });
  const create = trpc.jobAlerts.create.useMutation();

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
    setBadEmail(!ok);
    if (!ok) { document.getElementById(`${id}-email`)?.focus(); return; }
    create.mutate({ email: email.trim(), category: category || null, employmentType: type || null, province: province || null, frequency, website });
  };

  if (create.data) {
    const on = create.data.state === 'on';
    return (
      <PageShell narrow>
        <AlertPanel title={t(on ? 'jobAlerts.on.title' : 'jobAlerts.check.title')} body={t(on ? 'jobAlerts.on.body' : 'jobAlerts.check.body')}>
          <Link to="/opportunities" className="btn-copper">{t('jobAlerts.browse')}</Link>
          <button type="button" onClick={() => create.reset()} className="btn-outline-ink">{t('jobAlerts.another')}</button>
        </AlertPanel>
      </PageShell>
    );
  }

  const off = available.data?.available === false;
  return (
    <PageShell narrow>
      <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-6xl">{t('jobAlerts.title')}</h1>
      <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-muted">{t('jobAlerts.body')}</p>
      {off ? <p role="status" className="mt-8 font-medium">{t('jobAlerts.error.ALERT_UNAVAILABLE')}</p> : (
        <form onSubmit={onSubmit} noValidate className="mt-8 rounded-[1.75rem] bg-white p-5 sm:p-8">
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-field`} className="mb-2 block font-medium">{t('jobs.filter.category')}</label>
              <select id={`${id}-field`} className={selectClass} value={category} onChange={(event) => setCategory(known(event.target.value, JOB_CATEGORIES))}>
                <option value="">{t('jobAlerts.field.all')}</option>
                {JOB_CATEGORIES.map((item) => <option key={item} value={item}>{label('jobs.category', item)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-type`} className="mb-2 block font-medium">{t('jobs.filter.type')}</label>
              <select id={`${id}-type`} className={selectClass} value={type} onChange={(event) => setType(known(event.target.value, EMPLOYMENT_TYPES))}>
                <option value="">{t('jobAlerts.type.all')}</option>
                {EMPLOYMENT_TYPES.map((item) => <option key={item} value={item}>{label('jobs.type', item)}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor={`${id}-province`} className="mb-2 block font-medium">{t('jobs.filter.province')}</label>
              <select id={`${id}-province`} className={selectClass} value={province} onChange={(event) => setProvince(known(event.target.value, ZAMBIA_PROVINCES))}>
                <option value="">{t('jobAlerts.province.all')}</option>
                {ZAMBIA_PROVINCES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${id}-email`} className="mb-2 block font-medium">{t('jobAlerts.email')}</label>
              <input
                id={`${id}-email`} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required
                className={fieldClass} value={email} onChange={(event) => { setTyped(event.target.value); setBadEmail(false); }}
                aria-invalid={badEmail || undefined} aria-describedby={badEmail ? `${id}-email-error` : undefined}
              />
              {badEmail && <p id={`${id}-email-error`} className="mt-2 font-medium text-copper-deep">{t('jobAlerts.error.email')}</p>}
            </div>
            <div className="sm:col-span-2"><FrequencyChoice value={frequency} onChange={setFrequency} /></div>
          </div>
          {/* Off the page for people and screen readers; robots fill it in. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} />
          </div>
          {create.isError && <p role="alert" className="mt-5 font-medium text-copper-deep">{alertError(create.error)}</p>}
          <button type="submit" disabled={create.isPending} className="btn-copper mt-7 w-full disabled:opacity-60 sm:w-auto">{t(create.isPending ? 'jobAlerts.submitting' : 'jobAlerts.submit')}</button>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-ink-muted">{t('jobAlerts.note')} {t('legal.alert.before')} <LegalLink to="/privacy">{t('legal.privacy')}</LegalLink></p>
        </form>
      )}
    </PageShell>
  );
}
