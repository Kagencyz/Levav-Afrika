// PDR-0046: everything waiting for the member in one place. People come first, then new matches.
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import { useTasksWithOffers } from '@/components/quickwork/Offers';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { useWaiting } from '@/components/Bell';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';
import { PageShell, StateMessage, errorMessage, formatDate, locationLabel, primaryButton } from '@/components/jobs/jobUi';
import { reasonText } from '@/components/jobs/matchUi';

export default function Notifications() {
  const utils = trpc.useUtils();
  const list = trpc.alerts.list.useQuery(undefined, { retry: 1 });
  const { bookings } = useWaiting();
  const markSeen = trpc.alerts.markSeen.useMutation({ onSuccess: () => void utils.alerts.summary.invalidate() });
  const sent = useRef(false);
  const data = list.data;

  // Seen once they are on the screen. The "New" labels stay until the next visit.
  useEffect(() => {
    const fresh = data?.matches.filter((match) => !match.seenAt).map((match) => match.alertId) ?? [];
    if (sent.current || fresh.length === 0) return;
    sent.current = true;
    markSeen.mutate({ alertIds: fresh });
  }, [data, markSeen]);

  const withOffers = useTasksWithOffers();
  const updates = trpc.notices.list.useQuery();
  const seeUpdates = trpc.notices.markSeen.useMutation({ onSuccess: () => void utils.notices.unseen.invalidate() });
  const updatesSent = useRef(new Set<string>());
  useEffect(() => {
    const fresh = updates.data?.filter((notice) => !notice.seenAt && !updatesSent.current.has(notice.id)).map((notice) => notice.id) ?? [];
    if (fresh.length === 0) return;
    for (const id of fresh) updatesSent.current.add(id);
    seeUpdates.mutate({ ids: fresh });
  }, [updates.data, seeUpdates]);
  const people = [
    withOffers > 0 && { to: '/quickwork?tab=post', text: withOffers === 1 ? t('offer.now.one') : t('offer.now', { count: withOffers }) },
    bookings > 0 && { to: '/quickwork?tab=bookings', text: t('workspace.now.booking.title', { count: bookings }) },
    data && data.requests > 0 && { to: '/profile/create#requests', text: t('workspace.now.requests.title', { count: data.requests }) },
  ].filter((item): item is { to: string; text: string } => Boolean(item));

  return (
    <PageShell narrow>
      <h1 className="font-display text-4xl font-semibold leading-[1.02] tracking-[-0.035em] text-ink sm:text-5xl">{t('alerts.title')}</h1>
      {list.isPending ? (
        <div className="flex justify-center py-20" role="status"><Loader2 className="h-8 w-8 animate-spin text-copper-deep" aria-hidden="true" /><span className="sr-only">{t('global.state.loading')}</span></div>
      ) : list.isError ? (
        <p role="alert" className="mt-8 text-copper-deep">{errorMessage(list.error)}</p>
      ) : (
        <>
          {people.length > 0 && (
            <section aria-labelledby="alerts-people" className="mt-10">
              <h2 id="alerts-people" className="font-display text-2xl font-semibold tracking-[-0.025em]">{t('alerts.people')}</h2>
              <ul className="mt-3 space-y-2">
                {people.map((item) => <li key={item.to}><Link to={item.to} className="flex min-h-14 items-center rounded-2xl bg-malachite px-5 py-3 font-medium text-paper hover:bg-[#0A4738] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">{item.text}</Link></li>)}
              </ul>
            </section>
          )}
          {updates.data && updates.data.length > 0 && (
            <section aria-labelledby="alerts-quickwork" className="mt-10">
              <h2 id="alerts-quickwork" className="font-display text-2xl font-semibold tracking-[-0.025em]">{t('notice.section')}</h2>
              <ul className="mt-4 divide-y divide-rule rounded-2xl bg-white px-5">
                {updates.data.map((notice) => (
                  <li key={notice.id}>
                    <Link to={`/quickwork?tab=${notice.tab}`} className="block py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
                      <span className={`block break-words ${notice.seenAt ? 'text-ink' : 'font-semibold text-ink'}`}>{t(`notice.${notice.kind}.line` as CopyKey, { title: notice.title })}</span>
                      <span className="mt-1 block text-sm text-ink-muted">{formatDate(notice.createdAt)}{!notice.seenAt && <span className="ml-3 font-semibold text-copper-deep">{t('alerts.new')}</span>}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="alerts-matches" className="mt-10">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <h2 id="alerts-matches" className="font-display text-2xl font-semibold tracking-[-0.025em]">{t('alerts.matches')}</h2>
              <Link to="/job-alerts" className="inline-flex min-h-11 items-center font-medium text-copper-deep underline underline-offset-[6px]">{t('jobAlerts.entry')}</Link>
              {data!.matches.length > 0 && <Link to="/matches/apply" className={primaryButton}>{t('applyMany.entry')}</Link>}
            </div>
            {data!.matches.length === 0 ? (
              <div className="mt-5">
                {data!.state === 'ok'
                  ? <StateMessage title={t('alerts.none.title')} body={t('alerts.none.body')} action={<Link to="/opportunities" className={primaryButton}>{t('landing.cta.seeker')}</Link>} />
                  : <StateMessage title={t(data!.state === 'noProfile' ? 'matches.noProfile.title' : 'matches.thin.title')} body={t(data!.state === 'noProfile' ? 'matches.noProfile.body' : 'matches.thin.body')} action={<Link to="/profile/create" className={primaryButton}>{t(data!.state === 'noProfile' ? 'matches.noProfile.action' : 'matches.thin.action')}</Link>} />}
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {data!.matches.map(({ alertId, seenAt, job, reason }) => (
                  <li key={alertId}>
                    <Link to={`/jobs/${job.id}`} className="group flex gap-4 rounded-2xl bg-white p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
                      <EmployerLogo name={job.employerName} />
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-baseline gap-x-3">
                          <span className="font-display text-lg font-semibold leading-snug tracking-[-0.02em] group-hover:text-copper-deep">{job.title}</span>
                          {!seenAt && <span className="text-sm font-semibold text-copper-deep">{t('alerts.new')}</span>}
                        </span>
                        <span className="block text-ink-muted">{job.employerName}, {locationLabel(job)}</span>
                        {reason && <span className="mt-1 block text-sm text-malachite">{reasonText(reason)}</span>}
                        {job.closesAt && <span className="mt-1 block text-sm text-ink-muted">{t('jobs.card.closes', { date: formatDate(job.closesAt) })}</span>}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </PageShell>
  );
}
