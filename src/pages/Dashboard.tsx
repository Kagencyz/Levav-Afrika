import { Link } from 'react-router';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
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
import { openToMember, stillToApply } from '@/lib/applyQueue';
import { formatDate } from '@/components/jobs/jobUi';
import { reasonText } from '@/components/jobs/matchUi';
import { useBookingsWaiting } from '@/components/quickwork/Booking';

/* The member's workspace. Every figure is a count of their own rows from
   dashboard.summary; every link goes to a working page (PDR-0025). No
   completeness percentage or profile-strength score (COPY_DICTIONARY §15). */

type Summary = inferRouterOutputs<AppRouter>['dashboard']['summary'];

const shell = 'mx-auto w-full max-w-[1100px] px-5 sm:px-8';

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

  const place = [...new Set([profile.town, profile.province].filter(Boolean))].join(', ');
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

type Step = { title: CopyKey; body: CopyKey; action: CopyKey; to: string; count?: number };

/** The one thing most worth doing now. People waiting on an answer come before the member's own set-up. */
function nextStep(data: Summary, bookingsWaiting: number, toApply: number): Step {
  const profile = data.talentProfile;
  if (bookingsWaiting > 0) return { title: 'workspace.now.booking.title', body: 'workspace.now.booking.body', action: 'workspace.now.booking.action', to: '/quickwork?tab=bookings', count: bookingsWaiting };
  if (data.pendingContactRequests > 0) return { title: 'workspace.now.requests.title', body: 'workspace.now.requests.body', action: 'workspace.now.requests.action', to: '/profile/create#requests', count: data.pendingContactRequests };
  if (!profile) return { title: 'workspace.now.profile.title', body: 'workspace.now.profile.body', action: 'workspace.profile.create', to: '/profile/create' };
  if (toApply > 0) return { title: 'workspace.now.apply.title', body: 'workspace.now.apply.body', action: 'applyMany.entry', to: '/matches/apply', count: toApply };
  if (profile.vettingStatus !== 'vetted' && profile.vettingStatus !== 'pending') return { title: 'workspace.now.vetting.title', body: 'workspace.now.vetting.body', action: 'workspace.now.vetting.action', to: '/profile/create' };
  if (profile.vettingStatus === 'pending') return { title: 'workspace.now.checking.title', body: 'workspace.now.checking.body', action: 'workspace.now.checking.action', to: '/matches' };
  return { title: 'workspace.now.browse.title', body: 'workspace.now.browse.body', action: 'landing.cta.seeker', to: '/opportunities' };
}

function Now({ data }: { data: Summary }) {
  const waiting = useBookingsWaiting();
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const tracker = trpc.jobs.trackerList.useQuery();
  const toApply = matches.data?.state === 'ok' && tracker.data ? openToMember(stillToApply(matches.data.matches, tracker.data), data.talentProfile?.vettingStatus === 'vetted').length : 0;
  const status = data.talentProfile?.vettingStatus;
  const step = nextStep(data, waiting, toApply);
  return (
    <section aria-labelledby="ws-now" className="rounded-2xl bg-ink p-6 text-paper sm:p-8">
      <p className="label-mono text-paper/75">{t('workspace.now.label')}</p>
      <h2 id="ws-now" className="mt-4 max-w-2xl font-display text-3xl font-semibold leading-[1.02] tracking-[-0.03em] sm:text-4xl">{t(step.title, { count: step.count ?? 0 })}</h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-paper/80">{t(step.body)}</p>
      <Link to={step.to} className="btn-copper mt-6 inline-flex items-center gap-2 px-6 py-3 text-base">{t(step.action)} <ArrowRight size={16} aria-hidden="true" /></Link>
      {step.to === '/matches/apply' && status !== 'vetted' && status !== 'pending' && (
        <p className="mt-5 max-w-xl border-t border-paper/20 pt-4 text-sm leading-relaxed text-paper/80">
          {t('workspace.now.vetting.body')} <Link to="/profile/create" className="inline-flex min-h-11 items-center font-medium text-paper underline underline-offset-4">{t('workspace.now.vetting.title')}</Link>
        </p>
      )}
    </section>
  );
}

const BOARD = ['saved', 'applied', 'interviewing', 'offer'] as const;
const DAY = 24 * 60 * 60 * 1000;

/** Where every application stands, from the member's own tracker. The soonest closing dates come first. */
function ApplicationBoard() {
  const tracker = trpc.jobs.trackerList.useQuery();
  const rows = tracker.data ?? [];
  const now = Date.now();
  const active = rows
    .filter((row) => row.stage !== 'closed')
    .map((row) => ({ ...row, closes: row.closesAt ? new Date(row.closesAt).getTime() : null, open: row.jobStatus === 'open' && new Date(row.expiresAt).getTime() > now && (!row.closesAt || new Date(row.closesAt).getTime() > now) }));
  const urgency = (row: (typeof active)[number]) => (row.stage === 'offer' ? 0 : row.stage === 'interviewing' ? 1 : row.stage === 'saved' && row.open ? 2 : 3);
  const shown = [...active].sort((a, b) => urgency(a) - urgency(b) || (a.closes ?? Infinity) - (b.closes ?? Infinity)).slice(0, 5);
  return (
    <section aria-labelledby="ws-board" className="border-t border-ink pt-5">
      <h2 id="ws-board" className="label-mono text-ink-muted">{t('workspace.board.title')}</h2>
      <dl className="mt-4 grid grid-cols-2 border-l border-t border-rule sm:grid-cols-4">
        {BOARD.map((stage) => (
          <div key={stage} className="flex flex-col-reverse border-b border-r border-rule p-4">
            <dt className="mt-2 text-sm text-ink-muted">{t(`jobs.tracker.stage.${stage}`)}</dt>
            <dd className="font-display text-4xl font-semibold leading-none tracking-[-0.04em] tabular-nums">{tracker.isPending ? '–' : active.filter((row) => row.stage === stage).length}</dd>
          </div>
        ))}
      </dl>
      {tracker.isError ? (
        <p role="alert" className="mt-4 text-sm text-copper-deep">{t('global.error.generic.title')}</p>
      ) : shown.length > 0 ? (
        <ul className="border-b border-rule">
          {shown.map((row) => (
            <li key={row.jobId} className="border-b border-rule last:border-b-0">
              <Link to={`/jobs/${row.jobId}`} className="flex min-h-16 items-center gap-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-ink">{row.title}</span>
                  <span className="block text-sm text-ink-muted">{row.employerName}</span>
                  <span className={`block text-sm ${row.stage === 'saved' && row.open && row.closes && row.closes - now < 7 * DAY ? 'font-medium text-copper-deep' : 'text-ink-muted'}`}>
                    {row.open ? (row.closesAt ? t('jobs.card.closes', { date: formatDate(row.closesAt) }) : t('jobs.detail.fact.closes.none')) : t('jobs.mine.jobClosed')}
                  </span>
                </span>
                <span className="shrink-0 rounded-full border border-rule px-3 py-1 text-xs text-ink">{t(`jobs.tracker.stage.${row.stage}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : tracker.data ? (
        <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{t('workspace.board.empty')}</p>
      ) : null}
      <Link to="/my-jobs" className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline">{t('workspace.board.all')} <ArrowRight size={16} aria-hidden="true" /></Link>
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
function MatchesPanel({ vetted }: { vetted: boolean }) {
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const tracker = trpc.jobs.trackerList.useQuery();
  const data = matches.data;
  if (!data || data.state !== 'ok' || !tracker.data) return null;
  const todo = stillToApply(data.matches, tracker.data);
  return (
    <section aria-labelledby="ws-matches" className="border-t border-ink pt-5">
      <h2 id="ws-matches" className="label-mono text-ink-muted">{t('matches.dashboard.title')}</h2>
      {todo.length === 0 ? (
        <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{t('matches.dashboard.none')}</p>
      ) : (
        <>
          <p className="mt-4 text-base text-ink-muted">
            {todo.length === 1 ? t('matches.count.one') : t('matches.count', { count: todo.length })}
          </p>
          <ul className="mt-3 border-b border-rule">
            {todo.slice(0, 3).map((match) => (
              <li key={match.job.id} className="border-t border-rule">
                <Link
                  to={`/jobs/${match.job.id}`}
                  className="flex min-h-14 items-center gap-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
                >
                  <span className="flex-1">
                    <span className="block font-medium text-ink">{match.job.title}</span>
                    <span className="block text-sm text-ink-muted">{match.job.employerName}</span>
                    {match.reasons[0] && <span className="block text-sm text-malachite">{reasonText(match.reasons[0])}</span>}
                  </span>
                  <ArrowRight size={16} aria-hidden="true" className="shrink-0 text-copper-deep" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {openToMember(todo, vetted).length > 0 && <Link to="/matches/apply" className="mr-6 mt-5 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline">{t('applyMany.entry')} <ArrowRight size={16} aria-hidden="true" /></Link>}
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

/** Levav 28: practice at the member's own pace, and never a step a job depends on. */
function Practice() {
  const current = trpc.levav28.current.useQuery(undefined, { retry: 1 });
  const week = current.data?.week;
  const answered = week ? week.days.filter((day) => day.answer !== null).length : 0;
  return (
    <section aria-labelledby="ws-practice" className="border-t border-ink pt-5">
      <h2 id="ws-practice" className="label-mono text-ink-muted">{t('practice.nav')}</h2>
      {week && !week.finished ? (
        <>
          <p className="mt-4 text-lg font-medium text-ink">{week.title}</p>
          <p className="mt-1 text-sm text-ink-muted">{t('workspace.practice.progress', { done: answered, total: week.totalDays })}</p>
          <div aria-hidden="true" className="mt-3 flex max-w-xs gap-1">
            {Array.from({ length: week.totalDays }, (_, n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n < answered ? 'bg-malachite' : 'bg-ink/15'}`} />)}
          </div>
        </>
      ) : (
        <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{t('practice.dashboard.body')} {t('practice.pace')}</p>
      )}
      <Link to="/levav28" className="mt-3 inline-flex min-h-11 items-center gap-2 font-medium text-copper-deep underline-offset-4 hover:underline">
        {t(week && !week.finished ? 'workspace.practice.continue' : 'practice.offer.action')} <ArrowRight size={16} aria-hidden="true" />
      </Link>
    </section>
  );
}

function QuickWorkPanel() {
  const waiting = useBookingsWaiting();
  return (
    <section aria-labelledby="ws-quickwork" className="border-t border-ink pt-5">
      <h2 id="ws-quickwork" className="label-mono text-ink-muted">{t('nav.quickwork')}</h2>
      <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{waiting > 0 ? t('workspace.now.booking.title', { count: waiting }) : t('workspace.quickwork.body')}</p>
      <div className="mt-3 flex flex-wrap gap-x-6">
        {([['/quickwork?tab=bookings', 'workspace.quickwork.bookings'], ['/quickwork?tab=mine', 'workspace.quickwork.mine'], ['/quickwork?tab=tasks', 'workspace.quickwork.tasks']] as const).map(([to, key]) => (
          <Link key={to} to={to} className="inline-flex min-h-11 items-center font-medium text-copper-deep underline-offset-4 hover:underline">{t(key)}</Link>
        ))}
      </div>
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
          <Now data={data} />
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
            <ApplicationBoard />
            <MatchesPanel vetted={data.talentProfile?.vettingStatus === 'vetted'} />
          </div>
          <div className="grid grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
            <QuickWorkPanel />
            <Practice />
          </div>
          <Tools />

          <div className="grid grid-cols-1 gap-14 lg:grid-cols-2 lg:gap-12">
            <ProfilePanel profile={data.talentProfile} />
            <Organisation organizations={data.organizations} />
          </div>
          <p className="text-sm text-ink-muted">{t('workspace.signedInAs', { email: data.account.email })}</p>
        </div>
      )}
    </div>
  );
}
