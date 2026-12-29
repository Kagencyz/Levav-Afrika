import { Link } from 'react-router';
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  FileText,
  Gauge,
  Loader2,
  Lock,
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
import { EmployerLogo } from '@/components/jobs/EmployerLogo';
import { LevavIdCard } from '@/components/profile/LevavIdCard';
import { formatDate } from '@/components/jobs/jobUi';
import { reasonText } from '@/components/jobs/matchUi';
import { Photo } from '@/components/brand/Photo';
import { PICTURES } from '@/assets/people';
import { useBookingsWaiting } from '@/hooks/useQuickworkWaiting';

/* The member's workspace. Every figure is a count of their own rows from
   dashboard.summary; every link goes to a working page (PDR-0025). No
   completeness percentage or profile-strength score (COPY_DICTIONARY §15). */

type Summary = inferRouterOutputs<AppRouter>['dashboard']['summary'];

const shell = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';

const card = 'rounded-[1.75rem] bg-white p-6 sm:p-8';
const cardTitle = 'font-display text-2xl font-semibold tracking-[-0.025em]';
const cardLink = 'inline-flex min-h-11 items-center font-medium text-copper-deep underline decoration-copper-deep/30 underline-offset-[6px] hover:decoration-copper-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper';

function vettingKey(status: NonNullable<Summary['talentProfile']>['vettingStatus']): CopyKey {
  switch (status) {
    case 'vetted': return 'talent.vetting.vetted.title';
    case 'pending': return 'talent.vetting.pending.title';
    case 'rejected': return 'talent.vetting.rejected.title';
    default: return 'talent.vetting.draft.title';
  }
}

/** Readiness exactly as the server states it: the band never appears without its confidence and coverage (WRI-001). */
function Readiness() {
  const mine = trpc.wri.mine.useQuery(undefined, { retry: 1 });
  const overall = mine.data?.wri?.overall;
  return (
    <Link to="/wri" className="group flex items-center justify-between gap-4 rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper">
      <span>
        <span className="block font-medium group-hover:underline group-hover:underline-offset-4">{t('id.card.wri')}</span>
        <span className="block text-sm leading-snug text-paper/80">
          {overall?.band
            ? t('wri.summary', { band: t(`wri.band.${overall.band}` as CopyKey), confidenceLabel: t(`wri.confidence.${overall.confidenceBand}.label` as CopyKey), covered: overall.measured, total: overall.total })
            : t(mine.isPending ? 'id.card.wri.loading' : mine.isError ? 'id.card.wri.unavailable' : 'id.card.wri.none')}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-sm text-paper/80"><Lock size={13} aria-hidden="true" />{t('id.card.wri.private')}</span>
      </span>
      <ArrowRight size={18} aria-hidden="true" className="shrink-0" />
    </Link>
  );
}

function IdCard({ profile }: { profile: NonNullable<Summary['talentProfile']> }) {
  const photo = trpc.photo.mine.useQuery(undefined, { retry: 1 });
  const place = [...new Set([profile.town, profile.province].filter(Boolean))].join(', ');
  const checked = profile.vettingStatus === 'vetted';
  return (
    <section aria-label={t('id.card.label')}>
      <LevavIdCard
        name={profile.name}
        headline={profile.headline}
        place={place}
        photoUrl={photo.data?.photo?.url}
        checked={checked}
        status={<p className="font-medium">{t(vettingKey(profile.vettingStatus))}</p>}
        readiness={<Readiness />}
      >
        <div className="flex flex-wrap items-center justify-between gap-x-6">
          <Link to="/profile/create" className="inline-flex min-h-11 items-center font-medium underline decoration-paper/40 underline-offset-[6px] hover:decoration-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper">{t('workspace.profile.edit')}</Link>
          {checked && <span className="text-sm text-paper/80">{t(profile.openToEmployers ? 'workspace.profile.visible' : 'workspace.profile.hidden')}</span>}
        </div>
      </LevavIdCard>
    </section>
  );
}

type Step = { title: CopyKey; body: CopyKey; action: CopyKey; to: string; count?: number };

/** The one thing most worth doing now. People waiting on an answer come before the member's own set-up. */
function nextStep(data: Summary, bookingsWaiting: number, toApply: number): Step {
  const profile = data.talentProfile;
  if (bookingsWaiting > 0) return { title: 'workspace.now.booking.title', body: 'workspace.now.booking.body', action: 'workspace.now.booking.action', to: '/quickwork?tab=bookings', count: bookingsWaiting };
  if (data.pendingContactRequests > 0) return { title: 'workspace.now.requests.title', body: 'workspace.now.requests.body', action: 'workspace.now.requests.action', to: '/profile/create#requests', count: data.pendingContactRequests };
  if (!profile && data.organizations.length > 0) return { title: 'workspace.now.org.title', body: 'workspace.now.org.body', action: 'workspace.employer.jobs', to: '/employer/jobs' };
  if (!profile) return { title: 'workspace.now.profile.title', body: 'workspace.now.profile.body', action: 'workspace.profile.create', to: '/profile/create' };
  if (toApply > 0) return { title: toApply === 1 ? 'workspace.now.apply.title.one' : 'workspace.now.apply.title', body: 'workspace.now.apply.body', action: 'applyMany.entry', to: '/matches/apply', count: toApply };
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
    <section aria-labelledby="ws-now" className="flex h-full flex-col rounded-[1.75rem] bg-ink p-6 text-paper sm:p-8">
      <p className="font-medium text-paper/80">{t('workspace.now.label')}</p>
      <h2 id="ws-now" className="mt-auto max-w-2xl text-balance pt-12 font-display text-[2.5rem] font-semibold leading-[0.98] tracking-[-0.04em] sm:text-5xl">{t(step.title, { count: step.count ?? 0 })}</h2>
      <p className="mt-3 max-w-xl text-base leading-relaxed text-paper/80">{t(step.body)}</p>
      <Link to={step.to} className="btn-copper mt-7 self-start !px-7 !py-3">{t(step.action)} <ArrowRight size={16} aria-hidden="true" /></Link>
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
    <section aria-labelledby="ws-board" className={`${card} h-full`}>
      <h2 id="ws-board" className={cardTitle}>{t('workspace.board.title')}</h2>
      <dl aria-label={t('workspace.stage.label')} className="mt-6 grid grid-cols-[1fr_1fr_1.45fr_0.8fr] gap-2 sm:grid-cols-4 sm:gap-3">
        {BOARD.map((stage) => (
          <div key={stage} className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="mt-2 text-[0.8125rem] leading-tight text-ink-muted sm:text-sm">{t(`jobs.tracker.stage.${stage}`)}</dt>
            <dd className="font-display text-[2.75rem] font-semibold leading-none tracking-[-0.05em] tabular-nums sm:text-6xl">{tracker.isPending ? '–' : active.filter((row) => row.stage === stage).length}</dd>
          </div>
        ))}
      </dl>
      {tracker.isError ? (
        <p role="alert" className="mt-4 text-sm text-copper-deep">{t('global.error.generic.title')}</p>
      ) : shown.length > 0 ? (
        <ul className="mt-6 border-t border-rule">
          {shown.map((row) => (
            <li key={row.jobId} className="border-b border-rule">
              <Link to={`/jobs/${row.jobId}`} className="flex min-h-16 items-center gap-4 py-3.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper">
                <EmployerLogo name={row.employerName} />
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
      <Link to="/my-jobs" className={`${cardLink} mt-4`}>{t('workspace.board.all')}</Link>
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

/** PDR-0031: the closest matches, as job cards. Hidden until there is a profile with something to match on. */
function MatchesPanel({ vetted }: { vetted: boolean }) {
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const tracker = trpc.jobs.trackerList.useQuery();
  const data = matches.data;
  if (!data || data.state !== 'ok' || !tracker.data) return null;
  const todo = stillToApply(data.matches, tracker.data);
  return (
    <section aria-labelledby="ws-matches">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <div>
          <h2 id="ws-matches" className="font-display text-[2rem] font-semibold leading-tight tracking-[-0.035em] sm:text-[2.5rem]">{t('workspace.matches.title')}</h2>
          {todo.length > 0 && <p className="mt-1 text-ink-muted">{todo.length === 1 ? t('matches.count.one') : t('matches.count', { count: todo.length })}</p>}
        </div>
        <div className="flex flex-wrap gap-x-6">
          {openToMember(todo, vetted).length > 0 && <Link to="/matches/apply" className={cardLink}>{t('applyMany.entry')}</Link>}
          <Link to="/matches" className={cardLink}>{t('matches.dashboard.all')}</Link>
        </div>
      </div>
      {todo.length === 0 ? (
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-muted">{t('matches.dashboard.none')}</p>
      ) : (
        <ul className="flow-list mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {todo.slice(0, 3).map(({ job, reasons }) => (
            <li key={job.id}>
              <Link to={`/jobs/${job.id}`} className="group flex h-full flex-col rounded-[1.5rem] bg-white p-6 transition-shadow duration-300 hover:shadow-[0_16px_36px_-22px_rgba(20,18,15,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
                <EmployerLogo name={job.employerName} />
                <span className="mt-6 font-display text-xl font-semibold leading-snug [overflow-wrap:anywhere] tracking-[-0.02em] group-hover:text-copper-deep">{job.title}</span>
                <span className="mt-1 text-ink-muted">{job.employerName}</span>
                {reasons[0] && <span className="mt-4 text-sm font-medium text-malachite">{reasonText(reasons[0])}</span>}
                {job.closesAt && <span className="mt-auto pt-3 text-sm text-ink-muted">{t('jobs.card.closes', { date: formatDate(job.closesAt) })}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Levav 28: practice at the member's own pace, and never a step a job depends on. */
function Practice() {
  const current = trpc.levav28.current.useQuery(undefined, { retry: 1 });
  const week = current.data?.week;
  const answered = week ? week.days.filter((day) => day.answer !== null).length : 0;
  return (
    <section aria-labelledby="ws-practice" className={`relative isolate flex flex-1 flex-col overflow-hidden rounded-[1.75rem] bg-[#DFA244] p-6 text-ink sm:p-8 ${week && !week.finished ? '' : 'xl:min-h-[28rem]'}`}>
      <h2 id="ws-practice" className={cardTitle}>{t('practice.nav')}</h2>
      {week && !week.finished ? (
        <>
          <p className="mt-4 text-lg font-medium text-ink">{week.title}</p>
          <p className="mt-1">{t('workspace.practice.progress', { done: answered, total: week.totalDays })}</p>
          <div aria-hidden="true" className="mt-4 flex gap-1.5">
            {Array.from({ length: week.totalDays }, (_, n) => <span key={n} className={`h-2 flex-1 rounded-full ${n < answered ? 'bg-ink' : 'bg-ink/20'}`} />)}
          </div>
        </>
      ) : (
        <p className="mt-3 max-w-md text-lg leading-relaxed">{t('practice.dashboard.body')} {t('practice.pace')}</p>
      )}
      {!(week && !week.finished) && (<div className="absolute bottom-0 right-0 -z-10 hidden w-72 xl:block"><Photo picture={PICTURES.desk} sizes="288px" className="fade-into-ground" /></div>)}
      <div className="mt-auto pt-6"><Link to="/levav28" className="inline-flex min-h-12 items-center self-start rounded-full bg-ink px-6 font-semibold text-paper hover:bg-[#2B2721] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">
        {t(week && !week.finished ? 'workspace.practice.continue' : 'practice.offer.action')}
      </Link></div>
    </section>
  );
}

function QuickWorkPanel() {
  const waiting = useBookingsWaiting();
  return (
    <section aria-labelledby="ws-quickwork" className={card}>
      <h2 id="ws-quickwork" className={cardTitle}>{t('nav.quickwork')}</h2>
      <p className="mt-4 max-w-md text-base leading-relaxed text-ink-muted">{waiting > 0 ? t('workspace.now.booking.title', { count: waiting }) : t('workspace.quickwork.body')}</p>
      <div className="mt-3 flex flex-wrap gap-x-6">
        {([['/quickwork?tab=bookings', 'workspace.quickwork.bookings'], ['/quickwork?tab=mine', 'workspace.quickwork.mine'], ['/quickwork?tab=tasks', 'workspace.quickwork.tasks']] as const).map(([to, key]) => (
          <Link key={to} to={to} className={cardLink}>{t(key)}</Link>
        ))}
      </div>
    </section>
  );
}

function Tools() {
  return (
    <section aria-labelledby="ws-tools">
      <h2 id="ws-tools" className={cardTitle}>{t('workspace.tools.title')}</h2>
      <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {TOOLS.map((tool) => (
          <li key={tool.to + tool.key}>
            <Link
              to={tool.to}
              className="flex h-full min-h-28 flex-col justify-between gap-3 rounded-2xl border border-rule p-4 transition-colors hover:border-ink/40 hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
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
    <section aria-labelledby="ws-org" className="border-t border-rule pt-8">
      <h2 id="ws-org" className={cardTitle}>{t('workspace.employer.title')}</h2>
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
  /** Here to hire, with no job seeker's profile: their organisation comes first. */
  const hiringOnly = !data?.talentProfile && (data?.organizations.length ?? 0) > 0;
  const firstName = data?.account?.name?.trim().split(/\s+/)[0] || user?.firstName;

  return (
    <div className={`${shell} pb-20 pt-8 sm:pt-12`}>
      <header>
        <h1 className="break-words font-display text-[clamp(2.25rem,10.5vw,2.75rem)] sm:text-[clamp(2.75rem,7vw,5rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
          {firstName ? t('workspace.title', { name: firstName }) : t('workspace.title.anonymous')}
        </h1>
        <p className="mt-3 text-lg text-ink-muted">{t('workspace.subtitle')}</p>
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
        <div className="mt-8 space-y-14 sm:mt-10 sm:space-y-16">
          <div className={`grid grid-cols-1 gap-5 ${data.talentProfile ? 'lg:grid-cols-2' : ''}`}>
            {data.talentProfile && <IdCard profile={data.talentProfile} />}
            <Now data={data} />
          </div>
          {hiringOnly && <Organisation organizations={data.organizations} />}
          <MatchesPanel vetted={data.talentProfile?.vettingStatus === 'vetted'} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.35fr_1fr]">
            <ApplicationBoard />
            <div className="flex flex-col gap-5">
              <Practice />
              <QuickWorkPanel />
            </div>
          </div>
          <Tools />
          {!hiringOnly && <Organisation organizations={data.organizations} />}
          <p className="text-sm text-ink-muted">{t('workspace.signedInAs', { email: data.account.email })}</p>
        </div>
      )}
    </div>
  );
}
