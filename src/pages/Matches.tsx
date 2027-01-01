// PDR-0031: "Your matches". Open jobs that fit the member's own profile, each
// with why it fits and what is worth knowing. No score, no WRI (WRI-002).
import { Link } from 'react-router';
import { ArrowRight, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { PageShell, StateMessage, errorMessage, primaryButton } from '@/components/jobs/jobUi';
import { AiMatching } from '@/components/jobs/AiMatching';
import { MatchCard } from '@/components/jobs/matchUi';

export default function Matches() {
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const data = matches.data;

  return (
    <PageShell narrow>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('matches.title')}</h1>
      <p className="mt-2 text-ink/65">{t('matches.subtitle')}</p>
      <p className="mt-1 text-sm text-ink/65">{t('matches.basis')}</p>

      <AiMatching />

      <div className="mt-8">
        {matches.isPending ? (
          <div className="flex justify-center py-20" role="status">
            <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
            <span className="sr-only">{t('matches.loading')}</span>
          </div>
        ) : matches.isError ? (
          <p role="alert" className="rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{errorMessage(matches.error)}</p>
        ) : data?.state === 'noProfile' ? (
          <StateMessage
            title={t('matches.noProfile.title')}
            body={t('matches.noProfile.body')}
            action={<Link to="/profile/create" className={primaryButton}>{t('matches.noProfile.action')}</Link>}
          />
        ) : data?.state === 'thin' ? (
          <StateMessage
            title={t('matches.thin.title')}
            body={t('matches.thin.body')}
            action={<Link to="/profile/create" className={primaryButton}>{t('matches.thin.action')}</Link>}
          />
        ) : data && data.total === 0 ? (
          <StateMessage
            title={t('matches.empty.title')}
            body={t('matches.empty.body')}
            action={<Link to="/opportunities" className={primaryButton}>{t('matches.empty.action')}</Link>}
          />
        ) : data ? (
          <>
            <p role="status" className="text-sm text-ink/65">
              {data.total === 1
                ? t('matches.count.one')
                : data.total > data.matches.length
                  ? t('matches.count.capped', { count: data.total, shown: data.matches.length })
                  : t('matches.count', { count: data.total })}
            </p>
            <Link to="/matches/apply" className={`${primaryButton} mt-4`}>{t('applyMany.entry')} <ArrowRight size={16} aria-hidden="true" /></Link>
            <ul className="flow-list mt-6 space-y-5">
              {data.matches.map((match) => (
                <li key={match.job.id}><MatchCard match={match} /></li>
              ))}
            </ul>
            <p className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/65">
              {t('matches.better')}
              <Link to="/profile/create" className="inline-flex min-h-11 items-center gap-1 font-medium text-[#8A4316] underline-offset-4 hover:underline">
                {t('matches.better.action')}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </p>
          </>
        ) : null}
      </div>
    </PageShell>
  );
}
