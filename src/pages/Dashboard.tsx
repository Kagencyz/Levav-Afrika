import { Link } from 'react-router';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Check,
  FileText,
  Gauge,
  Loader2,
  MailQuestion,
  Target,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';

/* The member's workspace. Every figure is a count of their own rows from
   dashboard.summary; every link goes to a working page (PDR-0025). No
   completeness percentage or profile-strength score (COPY_DICTIONARY §15). */

type Summary = inferRouterOutputs<AppRouter>['dashboard']['summary'];

const shell = 'mx-auto w-full max-w-[1100px] px-5 sm:px-8';

function Stat({ label, value, detail, to }: { label: string; value: number; detail: string; to: string }) {
  return (
    <Link
      to={to}
      className="group flex flex-col border-t border-ink py-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper"
    >
      <span className="label-mono text-ink-muted">{label}</span>
      <span className="mt-3 font-display text-5xl font-semibold leading-none tracking-[-0.04em] tabular-nums">{value}</span>
      <span className="mt-3 flex items-center justify-between gap-3 text-sm text-ink-muted">
        {detail}
        <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-copper-deep transition-transform group-hover:translate-x-0.5" />
      </span>
    </Link>
  );
}

function vettingKey(status: NonNullable<Summary['talentProfile']>['vettingStatus']): CopyKey {
  switch (status) {
    case 'vetted': return 'talent.vetting.vetted.title';
    case 'pending': return 'talent.vetting.pending.title';
    case 'rejected': return 'talent.vetting.rejected.title';
    default: return 'talent.vetting.draft.title';
  }
}

function ProfilePanel({ profile }: { profile: Summary['talentProfile'] }) {
  if (!profile) {
    return (
      <section aria-labelledby="ws-profile" className="border-t border-ink pt-5">
        <h2 id="ws-profile" className="label-mono text-ink-muted">{t('workspace.profile.title')}</h2>
        <p className="mt-4 max-w-md text-lg leading-relaxed">{t('workspace.profile.none.body')}</p>
        <Link to="/profile/create" className="btn-copper mt-6 inline-flex items-center gap-2 px-6 py-3 text-base">
          {t('workspace.profile.create')}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    );
  }

  const place = [profile.town, profile.province].filter(Boolean).join(', ');
  const vetted = profile.vettingStatus === 'vetted';
  return (
    <section aria-labelledby="ws-profile" className="border-t border-ink pt-5">
      <h2 id="ws-profile" className="label-mono text-ink-muted">{t('workspace.profile.title')}</h2>
      <p className="mt-4 font-display text-3xl font-semibold tracking-[-0.03em]">{profile.name}</p>
      {profile.headline && <p className="mt-1 text-base text-ink-muted">{profile.headline}</p>}
      {place && <p className="mt-1 text-sm text-ink-muted">{place}</p>}

      <p className="mt-5 inline-flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 text-sm">
        {vetted && <BadgeCheck size={16} aria-hidden="true" className="text-malachite" />}
        <span>{t(vettingKey(profile.vettingStatus))}</span>
        {vetted && (
          <span className="text-ink-muted">
            · {t(profile.openToEmployers ? 'workspace.profile.visible' : 'workspace.profile.hidden')}
          </span>
        )}
      </p>

      {profile.skills.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label={t('talent.field.skills')}>
          {profile.skills.slice(0, 8).map((skill) => (
            <li key={skill} className="rounded-full bg-ink/[0.05] px-3 py-1 text-sm text-ink-muted">{skill}</li>
          ))}
        </ul>
      )}

      <Link
        to="/profile/create"
        className="mt-6 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline"
      >
        {t('workspace.profile.edit')}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

function NextSteps({ data }: { data: Summary }) {
  const profile = data.talentProfile;
  const steps: { key: CopyKey; to: string; done: boolean }[] = [
    { key: 'workspace.next.goals', to: '/welcome', done: Boolean(data.onboarding) },
    { key: 'workspace.next.profile', to: '/profile/create', done: Boolean(profile) },
    {
      key: 'workspace.next.vetting',
      to: '/profile/create',
      done: profile?.vettingStatus === 'pending' || profile?.vettingStatus === 'vetted',
    },
    { key: 'workspace.next.apply', to: '/opportunities', done: data.applications.total > 0 },
  ];

  return (
    <section aria-labelledby="ws-next" className="border-t border-ink pt-5">
      <h2 id="ws-next" className="label-mono text-ink-muted">{t('workspace.next.title')}</h2>
      <ol className="mt-4 border-b border-rule">
        {steps.map((step) => (
          <li key={step.key} className="border-t border-rule">
            <Link
              to={step.to}
              className="flex min-h-14 items-center gap-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
            >
              <span
                aria-hidden="true"
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border ${
                  step.done ? 'border-malachite bg-malachite text-paper' : 'border-ink/40'
                }`}
              >
                {step.done && <Check size={14} strokeWidth={3} />}
              </span>
              <span className={`flex-1 text-base ${step.done ? 'text-ink-muted' : 'text-ink'}`}>
                {t(step.key)}
                {step.done && <span className="sr-only"> ({t('workspace.next.done')})</span>}
              </span>
              {!step.done && <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-copper-deep" />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

const TOOLS: { key: CopyKey; to: string; icon: LucideIcon }[] = [
  { key: 'matches.nav', to: '/matches', icon: Target },
  { key: 'jobs.nav.mine', to: '/my-jobs', icon: Bookmark },
  { key: 'nav.cvBuilder', to: '/cv', icon: FileText },
  { key: 'wri.entry', to: '/wri', icon: Gauge },
  { key: 'nav.requests', to: '/profile/create#requests', icon: MailQuestion },
  { key: 'workspace.profile.edit', to: '/profile/create', icon: UserRound },
];

/** PDR-0031: the top three matches. Hidden until there is a profile with something to match on. */
function MatchesPanel() {
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const data = matches.data;
  if (!data || data.state !== 'ok') return null;
  return (
    <section aria-labelledby="ws-matches" className="border-t border-ink pt-5">
      <h2 id="ws-matches" className="label-mono text-ink-muted">{t('matches.dashboard.title')}</h2>
      {data.total === 0 ? (
        <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{t('matches.dashboard.none')}</p>
      ) : (
        <>
          <p className="mt-4 text-base text-ink-muted">
            {data.total === 1 ? t('matches.count.one') : t('matches.count', { count: data.total })}
          </p>
          <ul className="mt-3 border-b border-rule">
            {data.matches.slice(0, 3).map((match) => (
              <li key={match.job.id} className="border-t border-rule">
                <Link
                  to={`/jobs/${match.job.id}`}
                  className="flex min-h-14 items-center gap-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
                >
                  <span className="flex-1">
                    <span className="block font-medium text-ink">{match.job.title}</span>
                    <span className="block text-sm text-ink-muted">{match.job.employerName}</span>
                  </span>
                  <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-copper-deep" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <Link
        to="/matches"
        className="mt-5 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline"
      >
        {t('matches.dashboard.all')}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

/** Levav 28: practice, optional, and never a step a job depends on. */
function Practice() {
  return (
    <section aria-labelledby="ws-practice" className="border-t border-ink pt-5">
      <h2 id="ws-practice" className="label-mono text-ink-muted">{t('practice.nav')}</h2>
      <Link
        to="/levav28"
        className="mt-3 inline-flex min-h-11 items-center gap-2 text-base font-medium text-copper-deep underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
      >
        {t('practice.dashboard.body')}
        <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

function Tools() {
  return (
    <section aria-labelledby="ws-tools" className="border-t border-ink pt-5">
      <h2 id="ws-tools" className="label-mono text-ink-muted">{t('workspace.tools.title')}</h2>
      <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-rule bg-rule sm:grid-cols-3">
        {TOOLS.map((tool) => (
          <li key={tool.to + tool.key} className="bg-paper">
            <Link
              to={tool.to}
              className="flex min-h-20 flex-col justify-between gap-3 p-4 transition-colors hover:bg-ink/[0.03] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-copper"
            >
              <tool.icon size={20} aria-hidden="true" className="text-copper-deep" />
              <span className="text-sm font-medium">{t(tool.key)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Organisation({ organizations }: { organizations: Summary['organizations'] }) {
  const org = organizations[0];
  return (
    <section aria-labelledby="ws-org" className="border-t border-ink pt-5">
      <h2 id="ws-org" className="label-mono text-ink-muted">{t('workspace.employer.title')}</h2>
      {org ? (
        <>
          <p className="mt-4 font-display text-2xl font-semibold tracking-[-0.03em]">{org.organizationName}</p>
          <p className="mt-2 inline-flex items-center gap-2 text-sm text-ink-muted">
            {org.verificationStatus === 'verified' && <BadgeCheck size={16} aria-hidden="true" className="text-malachite" />}
            {t(`org.status.${org.verificationStatus}` as CopyKey)}
          </p>
          <Link
            to="/employer/jobs"
            className="mt-5 flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline"
          >
            {t('workspace.employer.jobs')}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{t('workspace.employer.none')}</p>
          <Link
            to="/employers"
            className="mt-5 flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline"
          >
            {t('workspace.employer.register')}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </>
      )}
    </section>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const summary = trpc.dashboard.summary.useQuery(undefined, { retry: 1 });
  const data = summary.data;
  const firstName = data?.account?.name?.trim().split(/\s+/)[0] || user?.firstName;

  return (
    <div className={`${shell} pb-16 pt-10 sm:pt-14`}>
      <header>
        <p className="label-mono text-copper-deep">{t('workspace.eyebrow')}</p>
        <h1 className="mt-3 font-display text-[clamp(2.25rem,7vw,4rem)] font-semibold leading-[0.95] tracking-[-0.04em]">
          {firstName ? t('workspace.title', { name: firstName }) : t('workspace.title.anonymous')}
        </h1>
        <p className="mt-3 text-base text-ink-muted">{t('workspace.subtitle')}</p>
      </header>

      {summary.isPending ? (
        <div className="mt-12 grid min-h-48 place-items-center border-t border-rule" role="status">
          <Loader2 className="h-7 w-7 animate-spin text-copper-deep" aria-hidden="true" />
          <span className="sr-only">{t('workspace.loading')}</span>
        </div>
      ) : summary.isError || !data?.account ? (
        <div role="alert" className="mt-12 border-t border-ink pt-5">
          <h2 className="font-display text-2xl font-semibold tracking-[-0.03em]">{t('workspace.error.title')}</h2>
          <p className="mt-2 text-base text-ink-muted">{t('workspace.error.body')}</p>
        </div>
      ) : (
        <div className="mt-10 space-y-14">
          <section aria-label={t('workspace.nav.label')} className="grid gap-x-8 sm:grid-cols-3">
            <Stat
              label={t('workspace.applications.label')}
              value={data.applications.total}
              detail={data.applications.total > 0
                ? t('workspace.applications.active', { count: data.applications.active })
                : t('workspace.applications.none')}
              to="/my-jobs"
            />
            <Stat
              label={t('workspace.tracked.label')}
              value={data.trackedJobs}
              detail={t('workspace.tracked.detail')}
              to="/my-jobs"
            />
            <Stat
              label={t('workspace.requests.label')}
              value={data.pendingContactRequests}
              detail={data.pendingContactRequests === 0
                ? t('workspace.requests.none')
                : data.pendingContactRequests === 1
                  ? t('workspace.requests.pending.one')
                  : t('workspace.requests.pending', { count: data.pendingContactRequests })}
              to="/profile/create#requests"
            />
          </section>

          <div className="grid grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
            <ProfilePanel profile={data.talentProfile} />
            <NextSteps data={data} />
          </div>

          <MatchesPanel />

          <Practice />

          <Tools />

          <div className="grid grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
            <Organisation organizations={data.organizations} />
            <section className="border-t border-rule pt-5">
              <p className="text-sm text-ink-muted">{t('workspace.signedInAs', { email: data.account.email })}</p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
