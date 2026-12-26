import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Search } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { LISTING_LIFETIME_DAYS } from '@api/lib/jobsCatalog';
import { formatDate, formatSalary, locationLabel, postedLabel } from '@/components/jobs/jobUi';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';
import { Photo } from '@/components/brand/Photo';
import { PICTURES } from '@/assets/people';
import { employerLogoUrl } from '@/lib/employerLogos';
import { useReducedMotion } from 'framer-motion';

/* Home (PDR-0045). One bold move: a deep malachite opening where a real person looks at real open
   jobs. Everything after it is quiet: white job cards, large pictures, plain headings. Every job,
   employer and number comes from a live query; nothing on this page is a marketing figure. */

type SearchData = inferRouterOutputs<AppRouter>['jobs']['search'];
type Job = SearchData['items'][number];

const shell = 'mx-auto w-full max-w-[1240px] px-5 sm:px-8';
const heading = 'font-display text-[clamp(2rem,4.6vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-balance';
const textLink = 'inline-flex min-h-11 items-center font-medium text-copper-deep underline decoration-copper-deep/30 underline-offset-[6px] hover:decoration-copper-deep focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-copper';

const QUICK_SEARCHES = [
  { key: 'landing.quick.lusaka', to: '/opportunities?province=Lusaka' },
  { key: 'landing.quick.copperbelt', to: '/opportunities?province=Copperbelt' },
  { key: 'landing.quick.entry', to: '/opportunities?level=entry' },
  { key: 'landing.quick.remote', to: '/opportunities?mode=remote' },
] as const;

const HERO_WORDS = ['landing.hero.word.1', 'landing.hero.word.2', 'landing.hero.word.3', 'landing.hero.word.4'] as const;
const TYPE_MS = 70;
const ERASE_MS = 35;
const HOLD_MS = 1800;

/** Types each phrase in turn, then erases it. Reduced motion shows the first phrase, still. */
function TypedPhrase() {
  const reduceMotion = useReducedMotion();
  const words = useMemo(() => HERO_WORDS.map((key) => t(key)), []);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(words[0] ?? '');
  const [erasing, setErasing] = useState(false);

  useEffect(() => {
    if (reduceMotion) return;
    const current = words[index] ?? '';
    let timer: ReturnType<typeof setTimeout>;
    if (!erasing && shown.length < current.length) {
      timer = setTimeout(() => setShown(current.slice(0, shown.length + 1)), TYPE_MS);
    } else if (!erasing) {
      timer = setTimeout(() => setErasing(true), HOLD_MS);
    } else if (shown.length > 0) {
      timer = setTimeout(() => setShown(shown.slice(0, -1)), ERASE_MS);
    } else {
      setErasing(false);
      setIndex((index + 1) % words.length);
      return;
    }
    return () => clearTimeout(timer);
  }, [reduceMotion, words, index, shown, erasing]);

  // Every phrase is laid out invisibly in one cell, so the box is always as tall as the
  // tallest phrase and the text below never moves while the phrase types or erases.
  return (
    <span className="inline-grid">
      {words.map((word) => (
        <span key={word} aria-hidden="true" className="invisible col-start-1 row-start-1">{word}</span>
      ))}
      <span className="col-start-1 row-start-1 justify-self-start">
        {shown}
        <span aria-hidden="true" className="ml-[0.06em] inline-block h-[0.82em] w-[0.07em] translate-y-[0.06em] bg-copper-light motion-safe:animate-pulse" />
      </span>
    </span>
  );
}

/** A live job, small enough to sit on a photograph. */
function MiniJob({ job, className }: { job: Job; className?: string }) {
  return (
    <Link
      to={`/jobs/${job.id}`}
      className={`flex items-center gap-3 rounded-2xl bg-white p-3 pr-5 text-ink shadow-[0_18px_40px_-18px_rgba(8,38,30,0.55)] transition-transform duration-300 hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper-light ${className ?? ''}`}
    >
      <EmployerLogo name={job.employerName} />
      <span className="min-w-0">
        <span className="block truncate font-medium">{job.title}</span>
        <span className="block truncate text-sm text-ink-muted">{job.employerName}</span>
      </span>
    </Link>
  );
}

function Hero({ data }: { data: SearchData | undefined }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const total = data?.total;
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/opportunities?q=${encodeURIComponent(q)}` : '/opportunities');
  };
  // Different employers, so the pair shows range rather than one company twice.
  const first = data?.items[0];
  const second = data?.items.find((job) => first && job.employerName !== first.employerName);

  return (
    <section aria-labelledby="hero-title" className="bg-malachite text-paper">
      <div className={`${shell} grid grid-cols-1 gap-12 pb-14 pt-12 sm:pt-16 lg:grid-cols-[1.25fr_0.85fr] lg:items-center lg:gap-16 lg:pb-20`}>
        <div>
          <h1 id="hero-title" className="font-display text-[clamp(2.75rem,6vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
            <span className="block">{t('landing.hero.lead')}</span>
            <TypedPhrase />
          </h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-paper/85 sm:text-xl">{t('landing.hero.body')}</p>

          <form onSubmit={onSubmit} role="search" className="mt-8 flex max-w-xl items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-copper-light">
            <label htmlFor="landing-search" className="sr-only">{t('jobs.search.placeholder')}</label>
            <Search size={20} aria-hidden="true" className="shrink-0 text-ink-muted" />
            <input
              id="landing-search"
              type="search"
              enterKeyHint="search"
              maxLength={120}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t('jobs.search.placeholder')}
              className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-ink-muted"
            />
            <button type="submit" className="btn-copper shrink-0 !rounded-xl !px-5">{t('jobs.search.action')}</button>
          </form>

          <ul aria-label={t('landing.hero.quick')} className="mt-3 flex flex-wrap gap-x-5">
            {QUICK_SEARCHES.map((item) => (
              <li key={item.key}>
                <Link to={item.to} className="inline-flex min-h-11 items-center text-paper underline decoration-paper/40 underline-offset-[6px] hover:decoration-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper">{t(item.key)}</Link>
              </li>
            ))}
          </ul>
          {total !== undefined && total > 0 && (
            <p className="mt-5 text-paper/85" aria-live="polite">{total === 1 ? t('landing.hero.count.one') : t('landing.hero.count', { count: total.toLocaleString('en-ZM') })}</p>
          )}
        </div>

        <div className="relative mx-auto w-full min-w-0 max-w-[460px] pb-8 lg:max-w-none">
          <div className="aspect-[4/5] overflow-hidden rounded-[1.75rem] bg-[#0A4738]">
            <Photo picture={PICTURES.goodNews} eager sizes="(min-width: 1024px) 500px, 90vw" />
          </div>
          <div className="absolute inset-x-4 bottom-0 space-y-3 sm:-left-8 sm:right-10">
            {first && <MiniJob job={first} />}
            {second && <MiniJob job={second} className="ml-6 hidden sm:flex" />}
          </div>
        </div>
      </div>
    </section>
  );
}

/** Who has open jobs now. Employers with a logo come first; none of them is presented as a partner. */
function Employers() {
  const employers = trpc.jobs.employers.useQuery(undefined, { staleTime: 5 * 60_000 });
  const list = useMemo(() => {
    const all = employers.data ?? [];
    return [...all.filter((e) => employerLogoUrl(e.name)), ...all.filter((e) => !employerLogoUrl(e.name))].slice(0, 9);
  }, [employers.data]);
  if (list.length < 3) return null;
  return (
    <section aria-labelledby="employers-heading" className={`${shell} pt-16 sm:pt-24`}>
      <h2 id="employers-heading" className={heading}>{t('landing.employers.title')}</h2>
      <ul className="mt-8 grid grid-cols-1 gap-x-8 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((employer, index) => (
          <li key={employer.name} className={index > 5 ? 'hidden sm:block' : ''}>
            <Link to={`/opportunities?q=${encodeURIComponent(employer.name)}`} className="group flex items-center gap-4 border-b border-rule py-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper">
              <EmployerLogo name={employer.name} className="h-14 w-14" />
              <span className="min-w-0">
                <span className="block truncate font-medium group-hover:underline group-hover:underline-offset-4">{employer.name}</span>
                <span className="block text-sm text-ink-muted">{employer.open === 1 ? t('landing.employers.one') : t('landing.employers.count', { count: employer.open })}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function LatestJobs({ data, loading }: { data: SearchData | undefined; loading: boolean }) {
  const jobs = data?.items.slice(0, 6) ?? [];
  return (
    <section className={`${shell} py-16 sm:py-24`} aria-labelledby="latest-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="latest-heading" className={heading}>{t('landing.latest.title')}</h2>
        <Link to="/opportunities" className={textLink}>{t('landing.latest.all')}</Link>
      </div>
      {loading && (
        <ul className="mt-8 grid gap-4 md:grid-cols-2" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <li key={i} className="h-36 rounded-2xl bg-white/70 motion-safe:animate-pulse" />)}
        </ul>
      )}
      {!loading && jobs.length === 0 && <p className="mt-8 max-w-xl text-lg text-ink-muted">{t('landing.latest.empty')}</p>}
      {jobs.length > 0 && (
        <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link to={`/jobs/${job.id}`} className="group flex h-full gap-4 rounded-2xl bg-white p-5 transition-shadow duration-300 hover:shadow-[0_16px_36px_-22px_rgba(20,18,15,0.45)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper sm:p-6">
                <EmployerLogo name={job.employerName} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-display text-xl font-semibold leading-snug tracking-[-0.02em] group-hover:text-copper-deep">{job.title}</span>
                  <span className="mt-1 text-ink-muted">{job.employerName}</span>
                  <span className="mt-4 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm">
                    <span>{locationLabel(job)}{formatSalary(job) ? `, ${formatSalary(job)}` : ''}</span>
                    <span className="text-ink-muted">{job.closesAt ? t('jobs.card.closes', { date: formatDate(job.closesAt) }) : postedLabel(job.publishedAt)}</span>
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** QuickWork: short paid tasks. The live talent cards are behind sign-in. */
function QuickWork() {
  const { isAuthenticated, isLoading } = useAuth();
  const sides = [
    { title: t('landing.quickwork.business.title'), body: t('landing.quickwork.business.body'), to: '/quickwork', cta: t('landing.quickwork.business.cta'), primary: true },
    { title: t('landing.quickwork.talent.title'), body: t('landing.quickwork.talent.body'), to: '/quickwork?tab=mine', cta: t('landing.quickwork.talent.cta'), primary: false },
  ];
  return (
    <section id="quickwork" aria-labelledby="quickwork-heading" className="scroll-mt-20 bg-white">
      <div className={`${shell} grid grid-cols-1 gap-10 py-16 sm:py-24 lg:grid-cols-2 lg:gap-16`}>
        <div className="aspect-[4/3] overflow-hidden rounded-[1.75rem] lg:aspect-auto lg:min-h-[34rem]">
          <Photo picture={PICTURES.team} sizes="(min-width: 1024px) 560px, 92vw" />
        </div>
        <div className="lg:py-4">
          <h2 id="quickwork-heading" className={heading}>{t('landing.quickwork.title')}</h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-muted">{t('landing.quickwork.body')}</p>
          <div className="mt-8 divide-y divide-rule border-t border-rule">
            {sides.map((side) => (
              <div key={side.title} className="py-7">
                <h3 className="font-display text-2xl font-semibold tracking-[-0.025em]">{side.title}</h3>
                <p className="mt-2 max-w-md leading-relaxed text-ink-muted">{side.body}</p>
                <Link to={side.to} className={side.primary ? 'btn-copper mt-5' : 'btn-outline-ink mt-5 text-ink hover:bg-ink hover:text-paper'}>{side.cta}</Link>
              </div>
            ))}
          </div>
          {!isLoading && !isAuthenticated && <p className="text-sm text-ink-muted">{t('landing.quickwork.signin')}</p>}
        </div>
      </div>
    </section>
  );
}

function Grow() {
  return (
    <section aria-labelledby="grow-heading" className={`${shell} py-16 sm:py-24`}>
      <h2 id="grow-heading" className={`${heading} max-w-2xl`}>{t('landing.tools.title')}</h2>
      <div className="mt-10 grid grid-cols-1 gap-x-5 gap-y-12 lg:grid-cols-2">
        <Panel picture={<Photo picture={PICTURES.desk} sizes="(min-width: 1024px) 700px, 92vw" />} shape="aspect-[10/11] bg-[#DFA244]" title={t('landing.tools.practice.title')} body={t('landing.tools.practice.body')} to="/levav28" action={t('landing.tools.practice.action')} />
        <Panel picture={<Photo picture={PICTURES.tablet} sizes="(min-width: 1024px) 500px, 92vw" />} shape="aspect-[10/11]" title={t('landing.tools.profile.title')} body={t('landing.tools.profile.body')} to="/profile/create" action={t('landing.tools.profile.action')} />
      </div>
    </section>
  );
}

function Panel({ picture, shape, title, body, to, action }: { picture: ReactNode; shape: string; title: string; body: string; to: string; action: string }) {
  return (
    <article className="flex flex-col">
      <div className={`overflow-hidden rounded-[1.75rem] ${shape}`}>{picture}</div>
      <h3 className="mt-6 font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">{title}</h3>
      <p className="mt-2 max-w-lg text-lg leading-relaxed text-ink-muted">{body}</p>
      <Link to={to} className={`${textLink} mt-2 self-start`}>{action}</Link>
    </article>
  );
}

function Rules() {
  const rules = [
    { title: t('landing.trust.fees.title'), body: t('landing.trust.fees.body') },
    { title: t('landing.trust.fresh.title'), body: t('landing.trust.fresh.body', { days: LISTING_LIFETIME_DAYS }) },
    { title: t('landing.trust.pay.title'), body: t('landing.trust.pay.body') },
    { title: t('landing.trust.verified.title'), body: t('landing.trust.verified.body') },
  ];
  return (
    <section aria-labelledby="rules-heading" className="bg-white">
      <div className={`${shell} grid grid-cols-1 gap-10 py-16 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
        <h2 id="rules-heading" className={heading}>{t('landing.trust.title')}</h2>
        <dl className="grid gap-x-10 gap-y-9 sm:grid-cols-2">
          {rules.map((rule) => (
            <div key={rule.title}>
              <dt className="font-display text-xl font-semibold tracking-[-0.02em]">{rule.title}</dt>
              <dd className="mt-2 leading-relaxed text-ink-muted">{rule.body}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

/** Two doors: someone looking for work, and someone looking for people. */
function Doors() {
  return (
    <section aria-label={t('landing.doors.label')} className={`${shell} grid grid-cols-1 gap-5 py-16 sm:py-24 md:grid-cols-2`}>
      <Door className="bg-malachite" picture={<Photo picture={PICTURES.phoneDesk} sizes="(min-width: 768px) 600px, 92vw" />} title={t('landing.doors.seeker.title')} body={t('landing.doors.seeker.body')} to="/opportunities" action={t('landing.cta.seeker')} />
      <Door className="bg-ink" picture={<Photo picture={PICTURES.review} sizes="(min-width: 768px) 600px, 92vw" />} title={t('landing.doors.employer.title')} body={t('landing.doors.employer.body')} to="/employer/jobs" action={t('landing.cta.employer')} />
    </section>
  );
}

function Door({ className, picture, title, body, to, action }: { className: string; picture: ReactNode; title: string; body: string; to: string; action: string }) {
  return (
    <article className={`flex flex-col overflow-hidden rounded-[1.75rem] text-paper ${className}`}>
      <div className="aspect-[16/10] overflow-hidden">{picture}</div>
      <div className="flex flex-1 flex-col items-start p-6 sm:p-9">
        <h2 className="font-display text-3xl font-semibold leading-tight tracking-[-0.03em] sm:text-4xl">{title}</h2>
        <p className="mb-7 mt-3 max-w-md text-lg leading-relaxed text-paper/85">{body}</p>
        <Link to={to} className="mt-auto inline-flex min-h-12 items-center rounded-full bg-paper px-7 font-semibold text-ink transition-colors hover:bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-paper">{action}</Link>
      </div>
    </article>
  );
}

export default function Home() {
  const search = trpc.jobs.search.useQuery({}, { staleTime: 60_000 });
  return (
    <div className="bg-paper text-ink">
      <Hero data={search.data} />
      <Employers />
      <LatestJobs data={search.data} loading={search.isLoading} />
      <QuickWork />
      <Grow />
      <Rules />
      <Doors />
    </div>
  );
}
