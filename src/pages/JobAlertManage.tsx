// PDR-0059: where the links in alert emails lead. The key is after the # and is sent only in a request body.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Loader2 } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { AlertPanel, FrequencyChoice, alertError, type Frequency } from '@/components/jobs/alertUi';
import { PageShell, formatDate, label } from '@/components/jobs/jobUi';

type Alert = inferRouterOutputs<AppRouter>['jobAlerts']['open'];

export default function JobAlertManage() {
  const key = useLocation().hash.slice(1);
  return key.startsWith('stop.') ? <StopOnly key={key} token={key.slice(5)} /> : <Manage key={key} token={key} />;
}

/** From a mail app's own unsubscribe link, which can stop the alert and nothing else. */
function StopOnly({ token }: { token: string }) {
  const stop = trpc.jobAlerts.stopByKey.useMutation();
  if (stop.data) return <PageShell narrow><AlertPanel title={t('jobAlerts.stopped.title')} body={t('jobAlerts.stopped.body')}><Link to="/job-alerts" className="btn-copper">{t('jobAlerts.another')}</Link></AlertPanel></PageShell>;
  return (
    <PageShell narrow>
      <section className="rounded-[1.75rem] bg-white p-6 sm:p-10">
        <h1 className="font-display text-3xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">{t('jobAlerts.manage.stop.title')}</h1>
        {stop.isError && <p role="alert" className="mt-5 font-medium text-copper-deep">{alertError(stop.error)}</p>}
        <button type="button" disabled={stop.isPending} onClick={() => stop.mutate({ token })} className="btn-copper mt-7 disabled:opacity-60">{t('jobAlerts.manage.stop')}</button>
      </section>
    </PageShell>
  );
}

function Manage({ token }: { token: string }) {
  const valid = /^[A-Za-z0-9_-]{43}$/.test(token);
  const [alert, setAlert] = useState<Alert | null>(null);
  const [frequency, setFrequency] = useState<Frequency | null>(null);
  const show = { onSuccess: (next: Alert) => { setAlert(next); setFrequency(null); } };
  const open = trpc.jobAlerts.open.useMutation(show);
  const start = trpc.jobAlerts.start.useMutation(show);
  const save = trpc.jobAlerts.setFrequency.useMutation(show);
  const stop = trpc.jobAlerts.stop.useMutation(show);
  const refuse = trpc.jobAlerts.refuse.useMutation(show);
  const { mutate } = open;
  useEffect(() => { if (valid) mutate({ token }); }, [valid, token, mutate]);

  const create = <Link to="/job-alerts" className="btn-copper">{t('jobAlerts.another')}</Link>;
  const browse = <Link to="/opportunities" className="btn-outline-ink">{t('jobAlerts.browse')}</Link>;
  if (!valid || alert?.state === 'gone') return <PageShell narrow><AlertPanel title={t('jobAlerts.gone.title')} body={t('jobAlerts.gone.body')}>{create}{browse}</AlertPanel></PageShell>;
  if (open.isError) {
    return <PageShell narrow><p role="alert" className="font-medium text-copper-deep">{alertError(open.error)}</p><button type="button" className="btn-copper mt-5" onClick={() => mutate({ token })}>{t('global.action.retry')}</button></PageShell>;
  }
  if (!alert) return <PageShell narrow><div className="flex justify-center py-20" role="status"><Loader2 className="h-8 w-8 animate-spin text-copper-deep" aria-hidden="true" /><span className="sr-only">{t('global.state.loading')}</span></div></PageShell>;
  if (alert.state === 'stopped') return <PageShell narrow><AlertPanel title={t('jobAlerts.stopped.title')} body={t('jobAlerts.stopped.body')}>{create}{browse}</AlertPanel></PageShell>;

  const waiting = alert.state === 'waiting';
  const busy = start.isPending || save.isPending || stop.isPending || refuse.isPending;
  const error = start.error ?? save.error ?? stop.error ?? refuse.error;
  const chosen = frequency ?? alert.frequency;
  const facts = [
    alert.category ? label('jobs.category', alert.category) : t('jobAlerts.field.all'),
    alert.employmentType ? label('jobs.type', alert.employmentType) : t('jobAlerts.type.all'),
    alert.province ?? t('jobAlerts.province.all'),
    ...(waiting ? [t(`jobAlerts.frequency.${alert.frequency}`)] : []),
  ];
  return (
    <PageShell narrow>
      <section className="rounded-[1.75rem] bg-white p-6 sm:p-10">
        <h1 aria-live="polite" className="font-display text-3xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">{t(waiting ? 'jobAlerts.manage.start.title' : start.isSuccess ? 'jobAlerts.on.title' : 'jobAlerts.manage.title')}</h1>
        <ul className="mt-5 flex flex-wrap gap-2">{facts.map((fact) => <li key={fact} className="rounded-lg bg-paper px-3 py-1.5">{fact}</li>)}</ul>
        <p className="mt-4 text-ink-muted">{t('jobAlerts.manage.for', { email: alert.email })}{!waiting && <><br />{t('jobAlerts.manage.ends', { date: formatDate(alert.endsAt) ?? '' })}</>}</p>
        {error && <p role="alert" className="mt-5 font-medium text-copper-deep">{alertError(error)}</p>}
        {waiting ? (
          <>
            <button type="button" disabled={busy} onClick={() => start.mutate({ token })} className="btn-copper mt-7 w-full disabled:opacity-60 sm:w-auto">{t('jobAlerts.manage.start')}</button>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-muted">{t('jobAlerts.manage.ignore')}</p>
            <button type="button" disabled={busy} onClick={() => refuse.mutate({ token })} className="btn-outline-ink mt-4 disabled:opacity-60">{t('jobAlerts.manage.notMe')}</button>
          </>
        ) : (
          <>
            <div className="mt-7"><FrequencyChoice value={chosen} onChange={(next) => { setFrequency(next); save.reset(); }} /></div>
            <p role="status" className="mt-3 min-h-6 font-medium text-malachite">{save.isSuccess && frequency === null ? t('jobAlerts.manage.saved') : ''}</p>
            <div className="mt-3 flex flex-wrap gap-3">
              {chosen !== alert.frequency && <button type="button" disabled={busy} onClick={() => save.mutate({ token, frequency: chosen })} className="btn-copper disabled:opacity-60">{t('jobAlerts.manage.save')}</button>}
              <button type="button" disabled={busy} onClick={() => stop.mutate({ token })} className="btn-outline-ink disabled:opacity-60">{t('jobAlerts.manage.stop')}</button>
              {browse}
            </div>
          </>
        )}
      </section>
    </PageShell>
  );
}
