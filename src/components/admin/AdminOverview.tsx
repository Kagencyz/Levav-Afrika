// PDR-0027: the admin desk's first tab. Live counts of real rows, with a
// shortcut to the tab where each queue is worked.
import type { ReactNode } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';

const usd = (value: number) => `$${value.toFixed(value < 1 ? 3 : 2)}`;

function Figure({ value, label, urgent }: { value: number; label: string; urgent?: boolean }) {
  return (
    <div>
      <p className={`font-display text-4xl font-semibold leading-none tracking-[-0.03em] tabular-nums ${urgent && value > 0 ? 'text-copper-deep' : 'text-ink'}`}>
        {value}
      </p>
      <p className="mt-2 text-sm text-ink-muted">{label}</p>
    </div>
  );
}

function Card({ title, children, action }: { title: string; children: ReactNode; action?: { onClick: () => void; show: boolean } }) {
  return (
    <section className="flex flex-col rounded-2xl border border-rule bg-white p-5">
      <h3 className="label-mono text-ink-muted">{title}</h3>
      <div className="mt-4 grid flex-1 grid-cols-2 gap-x-4 gap-y-5">{children}</div>
      {action?.show && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-5 self-start text-sm font-medium text-copper-deep underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
        >
          {t('admin.overview.act')} →
        </button>
      )}
    </section>
  );
}

export function AdminOverview({ onOpenTab }: { onOpenTab: (tab: string) => void }) {
  const overview = trpc.admin.overview.useQuery(undefined, { refetchOnWindowFocus: true });
  const d = overview.data;

  if (overview.isPending) {
    return (
      <div className="flex justify-center py-16" role="status">
        <Loader2 className="h-7 w-7 animate-spin text-copper-deep" aria-hidden="true" />
      </div>
    );
  }
  if (!d) {
    return <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{t('admin.overview.error')}</p>;
  }

  const time = new Date(d.generatedAt).toLocaleTimeString('en-ZM', { hour: '2-digit', minute: '2-digit' });

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-2xl text-ink">{t('admin.overview.title')}</h2>
        <div className="flex items-center gap-3 text-sm text-ink-muted">
          <span>{t('admin.overview.updated', { time })}</span>
          <button
            type="button"
            onClick={() => void overview.refetch()}
            disabled={overview.isFetching}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-rule px-3 text-ink hover:bg-ink/5 disabled:opacity-60"
          >
            <RefreshCw size={14} aria-hidden="true" className={overview.isFetching ? 'animate-spin' : ''} />
            {t('admin.overview.refresh')}
          </button>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card title={t('admin.overview.talent')} action={{ show: d.talent.waiting > 0, onClick: () => onOpenTab('vetting') }}>
          <Figure value={d.talent.waiting} label={t('admin.overview.talent.waiting')} urgent />
          <Figure value={d.talent.vetted} label={t('admin.overview.talent.vetted')} />
          <Figure value={d.talent.draft} label={t('admin.overview.talent.draft')} />
          <Figure value={d.talent.rejected} label={t('admin.overview.talent.rejected')} />
        </Card>
        <Card title={t('admin.overview.orgs')} action={{ show: d.organisations.waiting > 0, onClick: () => onOpenTab('orgs') }}>
          <Figure value={d.organisations.waiting} label={t('admin.overview.orgs.waiting')} urgent />
          <Figure value={d.organisations.verified} label={t('admin.overview.orgs.verified')} />
        </Card>
        <Card title={t('admin.overview.jobs')} action={{ show: d.jobs.waiting > 0, onClick: () => onOpenTab('review') }}>
          <Figure value={d.jobs.waiting} label={t('admin.overview.jobs.waiting')} urgent />
          <Figure value={d.jobs.open} label={t('admin.overview.jobs.open')} />
        </Card>
        <Card title={t('admin.overview.adverts')} action={{ show: d.jobs.adverts > 0, onClick: () => onOpenTab('scout') }}>
          <Figure value={d.jobs.adverts} label={t('admin.overview.adverts.waiting')} urgent />
          <p className="self-end text-sm text-ink-muted">{t('admin.overview.adverts.note')}</p>
        </Card>
        <Card title={t('admin.overview.people')}>
          <Figure value={d.users.total} label={t('admin.overview.people.total')} />
          <p className="self-end text-sm text-ink-muted">{t('admin.overview.people.week', { count: d.users.lastWeek })}</p>
        </Card>
        <Card title={t('admin.overview.applications')}>
          <Figure value={d.applications.total} label={t('admin.overview.applications.total')} />
          <p className="self-end text-sm text-ink-muted">{t('admin.overview.applications.week', { count: d.applications.lastWeek })}</p>
        </Card>
        <Card title={t('admin.overview.contact')}>
          <Figure value={d.contactRequests.waiting} label={t('admin.overview.contact.waiting')} />
          <Figure value={d.contactRequests.accepted} label={t('admin.overview.contact.accepted')} />
        </Card>
        <Card title={t('admin.overview.ai')}>
          <Figure value={d.ai.readsLast30Days} label={t('admin.overview.ai.reads')} />
          <Figure value={d.ai.scoutLast30Days} label={t('admin.overview.ai.scout')} />
          <p className="self-end text-sm text-ink-muted">
            {t('admin.overview.ai.cost', { month: usd(d.ai.costLast30DaysUsd), total: usd(d.ai.costAllTimeUsd) })}
          </p>
        </Card>
      </div>
    </div>
  );
}
