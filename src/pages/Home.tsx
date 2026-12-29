import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { Check, Search } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t, type CopyKey } from '@/copy';
import { LISTING_LIFETIME_DAYS } from '@api/lib/jobsCatalog';
import { formatDate, formatSalary, label, locationLabel, postedLabel } from '@/components/jobs/jobUi';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';
import { HiringCarousel } from '@/components/jobs/HiringCarousel';
import { Photo } from '@/components/brand/Photo';
import { PeoplePanels } from '@/components/brand/PeoplePanels';
import { PICTURES } from '@/assets/people';
import { TALENT_SLIDES } from '@/lib/peopleSlides';
import { LevavIdCard } from '@/components/profile/LevavIdCard';

/* Home (PDR-0045, PDR-0050). A deep malachite opening where a real person looks at real open jobs, then
   the story: why Levav exists, Levav 28 with a situation to try, the Levav ID, and what happens behind
   the scenes. Colour changes with the subject. Every job, employer and number comes from a live query,
   and every sentence describes something that works today. */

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

function Hero() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/opportunities?q=${encodeURIComponent(q)}` : '/opportunities');
  };

  return (
    <section aria-labelledby="hero-title" className="overflow-hidden bg-malachite text-paper">
      <div className="mx-auto grid w-full max-w-[1440px] grid-cols-1 gap-x-14 px-5 pb-10 pt-8 sm:px-8 sm:pt-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)] lg:grid-rows-[1fr_auto] lg:pb-14 lg:pt-10">
        <div className="lg:self-end">
          <h1 id="hero-title" className="text-balance font-display text-[clamp(2.6rem,5.6vw,5.5rem)] font-semibold leading-[0.95] tracking-[-0.05em]">{t('landing.hero.lead')}</h1>
          <p className="mt-4 max-w-lg text-base leading-relaxed text-paper/85 sm:mt-6 sm:text-xl">{t('landing.hero.body')}</p>

          <form onSubmit={onSubmit} role="search" className="mt-5 flex max-w-xl items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-ink focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-copper-light sm:mt-8">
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
        </div>

        <PeoplePanels slides={TALENT_SLIDES} className="mt-6 h-[21rem] sm:h-[28rem] lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:h-[clamp(30rem,72svh,42rem)]" />

        <div className="mt-4 lg:mb-2 lg:mt-3">
          <ul aria-label={t('landing.hero.quick')} className="flex flex-wrap gap-x-5">
            {QUICK_SEARCHES.map((item) => (
              <li key={item.key}>
                <Link to={item.to} className="inline-flex min-h-11 items-center text-paper underline decoration-paper/40 underline-offset-[6px] hover:decoration-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-paper">{t(item.key)}</Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

/** Who has open jobs now. None of them is presented as a partner. */
function Hiring({ total }: { total: number | undefined }) {
  const rows = trpc.jobs.employerRows.useQuery(undefined, { staleTime: 5 * 60_000 });
  // Holds its place while it loads, so the page below does not jump.
  if (rows.isPending) return <div aria-hidden="true" className="h-[38.8rem] bg-[#0A4738] sm:h-[40.6rem]" />;
  return rows.data ? <HiringCarousel employers={rows.data} total={total} /> : null;
}

function LatestJobs({ data, loading }: { data: SearchData | undefined; loading: boolean }) {
  // One job for each employer, so the newest six show range rather than one company again and again.
  const jobs = (data?.items ?? []).filter((job, i, all) => all.findIndex((other) => other.employerName.trim().toLowerCase() === job.employerName.trim().toLowerCase()) === i).slice(0, 6);
  return (
    <section className={`${shell} py-16 sm:py-24`} aria-labelledby="latest-heading">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2">
        <h2 id="latest-heading" className={`${heading} flow`}>{t('landing.latest.title')}</h2>
        <span className="flex flex-wrap gap-x-6">
          <Link to="/job-alerts" className={textLink}>{t('jobAlerts.entry')}</Link>
          <Link to="/opportunities" className={textLink}>{t('landing.latest.all')}</Link>
        </span>
      </div>
      {loading && (
        <ul className="mt-8 grid gap-4 md:grid-cols-2" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => <li key={i} className="h-36 rounded-2xl bg-white/70 motion-safe:animate-pulse" />)}
        </ul>
      )}
      {!loading && jobs.length === 0 && <p className="mt-8 max-w-xl text-lg text-ink-muted">{t('landing.latest.empty')}</p>}
      {jobs.length > 0 && (
        <ul className="flow-list mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {jobs.map((job) => (
            <li key={job.id}>
              <Link to={`/jobs/${job.id}`} className="group flex h-full flex-col rounded-[1.5rem] bg-white p-6 transition-shadow duration-300 hover:shadow-[0_18px_40px_-24px_rgba(20,18,15,0.5)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
                <span className="flex items-center gap-4">
                  <EmployerLogo name={job.employerName} className="h-14 w-14 rounded-2xl" />
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{job.employerName}</span>
                    <span className="block text-sm text-ink-muted">{postedLabel(job.publishedAt)}</span>
                  </span>
                </span>
                <span className="mt-5 font-display text-2xl font-semibold leading-[1.15] tracking-[-0.025em] [overflow-wrap:anywhere]">{job.title}</span>
                <span className="mt-4 flex flex-wrap gap-2 text-sm">
                  {[label('jobs.type', job.employmentType), label('jobs.seniority', job.seniority)].map((tag) => <span key={tag} className="rounded-lg bg-paper px-3 py-1.5">{tag}</span>)}
                </span>
                <span className="mt-auto pt-6">
                  <span className="flex items-center justify-between gap-4 border-t border-rule pt-4">
                    <span className="min-w-0">
                      <span className="block font-medium leading-snug">{formatSalary(job) ?? locationLabel(job)}</span>
                      {(formatSalary(job) || job.closesAt) && <span className="block truncate text-sm text-ink-muted">{[formatSalary(job) ? locationLabel(job) : '', job.closesAt ? t('jobs.card.closes', { date: formatDate(job.closesAt) }) : ''].filter(Boolean).join(', ')}</span>}
                    </span>
                    <span className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors group-hover:bg-copper">{t('landing.jobs.view')}</span>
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
    { title: t('landing.quickwork.business.title'), body: t('landing.quickwork.business.body'), to: '/quickwork?tab=talent', cta: t('landing.quickwork.business.cta'), primary: true },
    { title: t('landing.quickwork.talent.title'), body: t('landing.quickwork.talent.body'), to: '/quickwork?tab=mine', cta: t('landing.quickwork.talent.cta'), primary: false },
  ];
  return (
    <section id="quickwork" aria-labelledby="quickwork-heading" className="scroll-mt-20 bg-white">
      <div className={`${shell} grid grid-cols-1 gap-10 py-16 sm:py-24 lg:grid-cols-2 lg:gap-16`}>
        <div className="flow-frame aspect-[4/3] overflow-hidden rounded-[1.75rem] lg:aspect-auto lg:min-h-[34rem]">
          <Photo picture={PICTURES.team} sizes="(min-width: 1024px) 560px, 92vw" />
        </div>
        <div className="lg:py-4">
          <h2 id="quickwork-heading" className={`${heading} flow`}>{t('landing.quickwork.title')}</h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-ink-muted">{t('landing.quickwork.body')}</p>
          <div className="flow-list mt-8 divide-y divide-rule border-t border-rule">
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

/** Why Levav exists, in large plain type beside people at work. */
function Why() {
  return (
    <section aria-labelledby="why-heading" className={`${shell} grid grid-cols-1 gap-10 pb-16 sm:pb-24 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16`}>
      <div>
        <h2 id="why-heading" className="flow text-balance font-display text-[clamp(2.5rem,5.8vw,4.75rem)] font-semibold leading-[0.98] tracking-[-0.04em]">{t('story.why.title')}</h2>
        <p className="mt-7 max-w-xl text-xl leading-relaxed text-ink-muted">{t('story.why.body')}</p>
      </div>
      <div className="flow-frame aspect-square overflow-hidden rounded-[1.75rem]">
        <Photo picture={PICTURES.meeting} sizes="(min-width: 1024px) 500px, 92vw" />
      </div>
    </section>
  );
}

const ANSWERS = ['partial', 'sound', 'unsound'] as const;

/** One situation to try before signing up. It is an example written for this page, not one from a member's round. */
function TryOne() {
  const [answer, setAnswer] = useState<(typeof ANSWERS)[number] | null>(null);
  const result = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const choose = (next: typeof answer) => {
    setAnswer(next);
    // The buttons change, so focus follows what the person now needs to read.
    requestAnimationFrame(() => (next ? result.current : first.current)?.focus({ preventScroll: true }));
  };
  return (
    <div className="rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_36px_70px_-40px_rgba(70,38,6,0.6)] sm:p-8">
      <h3 id="try-title" className="font-display text-2xl font-semibold tracking-[-0.025em]">{t('story.try.label')}</h3>
      <p className="mt-5 font-semibold">{t('story.try.from')}</p>
      <p id="try-situation" className="mt-1 text-lg leading-relaxed">{t('story.try.stimulus')}</p>
      {answer ? (
        <div ref={result} tabIndex={-1} role="group" aria-labelledby="try-answer try-feedback" className="mt-6 focus:outline-none">
          <p id="try-answer" className="rounded-xl bg-paper px-4 py-3 leading-relaxed">{t(`story.try.${answer}` as CopyKey)}</p>
          <p id="try-feedback" className="mt-4 text-lg font-medium leading-relaxed text-malachite">{t(`story.try.${answer}.feedback` as CopyKey)}</p>
          <button type="button" onClick={() => choose(null)} className={`${textLink} mt-3`}>{t('story.try.again')}</button>
        </div>
      ) : (
        <ul aria-labelledby="try-title" aria-describedby="try-situation" className="mt-6 space-y-2.5">
          {ANSWERS.map((key, index) => (
            <li key={key}>
              <button ref={index === 0 ? first : undefined} type="button" onClick={() => choose(key)} className="w-full rounded-xl border border-ink/30 px-4 py-3.5 text-left leading-relaxed transition-colors hover:border-copper hover:bg-copper/[0.06] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">{t(`story.try.${key}` as CopyKey)}</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Levav 28, on the ochre of the owner's own illustration. */
function PracticeStory() {
  return (
    <section id="levav-28" aria-labelledby="l28-heading" className="scroll-mt-20 bg-[#DFA244] text-ink">
      <div className={`${shell} py-16 sm:py-24`}>
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16">
          <div>
            <h2 id="l28-heading" className="flow text-balance font-display text-[clamp(2.5rem,5.4vw,4.5rem)] font-semibold leading-[0.98] tracking-[-0.04em]">{t('story.28.title')}</h2>
            <p className="mt-6 max-w-xl text-lg leading-relaxed sm:text-xl">{t('story.28.body')}</p>
            <p className="mt-4 max-w-xl text-lg leading-relaxed sm:text-xl">{t('story.28.why')}</p>
            <Link to="/levav28" className="mt-8 inline-flex min-h-12 items-center rounded-full bg-ink px-7 font-semibold text-paper transition-colors hover:bg-[#2B2721] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink">{t('story.28.action')}</Link>
          </div>
          <div className="flow"><TryOne /></div>
        </div>
        <div className="mt-12 grid grid-cols-1 items-center gap-10 sm:mt-16 lg:grid-cols-[0.85fr_1.15fr] lg:gap-16">
        <div className="mx-auto w-full max-w-md lg:max-w-none">
          <Photo picture={PICTURES.desk} sizes="(min-width: 1024px) 480px, 92vw" className="fade-into-ground" />
        </div>
        <ol className="flow-list grid grid-cols-1 gap-x-10 gap-y-10 sm:grid-cols-2 lg:gap-y-14">
          {([1, 2, 3, 4] as const).map((n) => (
            <li key={n}>
              <h3 className="font-display text-2xl font-semibold leading-tight tracking-[-0.025em] sm:text-[1.75rem]">{t(`story.28.step.${n}.title` as CopyKey)}</h3>
              <p className="mt-2.5 text-lg leading-relaxed">{t(`story.28.step.${n}.body` as CopyKey)}</p>
            </li>
          ))}
        </ol>
        </div>
      </div>
    </section>
  );
}

/** The Levav ID beside what a CV can and cannot do. The card is an example with no person's name on it. */
function LevavId() {
  return (
    <section id="levav-id" aria-labelledby="id-heading" className={`${shell} scroll-mt-20 py-16 sm:py-24`}>
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div>
          <h2 id="id-heading" className="flow text-balance font-display text-[clamp(2.5rem,5.4vw,4.5rem)] font-semibold leading-[0.98] tracking-[-0.04em]">{t('story.id.title')}</h2>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-muted sm:text-xl">{t('story.id.body')}</p>
          <div className="mt-9 grid gap-8 sm:grid-cols-2">
            <div>
              <h3 className="text-ink-muted">{t('story.id.cv.title')}</h3>
              <ul className="mt-3 space-y-3 text-ink-muted">{([1, 2, 3] as const).map((n) => <li key={n}>{t(`story.id.cv.${n}` as CopyKey)}</li>)}</ul>
            </div>
            <div>
              <h3 className="font-semibold">{t('story.id.levav.title')}</h3>
              <ul className="mt-3 space-y-3">{([1, 2, 3] as const).map((n) => <li key={n} className="flex gap-3 font-medium"><Check size={20} strokeWidth={2.5} aria-hidden="true" className="mt-1 shrink-0 text-malachite" />{t(`story.id.levav.${n}` as CopyKey)}</li>)}</ul>
            </div>
          </div>
          <Link to="/profile/create" className="btn-copper mt-9">{t('story.id.action')}</Link>
        </div>
        <figure className="flow mx-auto w-full max-w-xl">
          <LevavIdCard name={t('id.card.sample.name')} headline={t('id.card.sample.headline')} place={t('id.card.sample.place')} checked />
          <figcaption className="mt-3 text-sm text-ink-muted">{t('id.card.sample.note')}</figcaption>
        </figure>
      </div>
      <div className="mt-14 grid grid-cols-1 gap-x-16 gap-y-8 border-t border-rule pt-10 lg:grid-cols-2">
        <div>
          <h3 className="font-display text-3xl font-semibold tracking-[-0.03em]">{t('story.id.wri.title')}</h3>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink-muted">{t('story.id.wri.body')}</p>
        </div>
        <p className="max-w-xl text-lg leading-relaxed text-ink-muted lg:pt-12">{t('story.id.found')}</p>
      </div>
    </section>
  );
}

/** What Levav does for a member between one visit and the next. A real sequence, so it is an ordered list. */
function BehindTheScenes() {
  return (
    <section aria-labelledby="behind-heading" className="bg-ink text-paper">
      <div className={`${shell} grid grid-cols-1 gap-10 py-16 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
        <div>
          <h2 id="behind-heading" className={`${heading} flow`}>{t('story.behind.title')}</h2>
          <div className="flow-frame mt-8 aspect-[4/5] max-w-sm overflow-hidden rounded-[1.75rem]">
            <Photo picture={PICTURES.tablet} sizes="(min-width: 1024px) 400px, 92vw" />
          </div>
        </div>
        <ol className="flow-list self-center">
          {([1, 2, 3, 4] as const).map((n) => (
            <li key={n} className="border-t border-paper/25 py-7 first:border-t-0 first:pt-0 last:pb-0">
              <h3 className="font-display text-2xl font-semibold tracking-[-0.025em] sm:text-3xl">{t(`story.behind.${n}.title` as CopyKey)}</h3>
              <p className="mt-2.5 max-w-xl text-lg leading-relaxed text-paper/80">{t(`story.behind.${n}.body` as CopyKey)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Rules() {
  const rules = [
    { title: t('landing.trust.fees.title'), body: t('landing.trust.fees.body') },
    { title: t('landing.trust.fresh.title'), body: t('landing.trust.fresh.body', { days: LISTING_LIFETIME_DAYS }) },
    { title: t('landing.trust.pay.title'), body: t('landing.trust.pay.body') },
    { title: t('landing.trust.verified.title'), body: t('landing.trust.verified.body') },
    { title: t('landing.trust.ads.title'), body: t('landing.trust.ads.body') },
    { title: t('landing.trust.private.title'), body: t('landing.trust.private.body') },
  ];
  return (
    <section aria-labelledby="rules-heading">
      <div className={`${shell} grid grid-cols-1 gap-10 py-16 sm:py-24 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16`}>
        <h2 id="rules-heading" className={`${heading} flow self-start`}>{t('landing.trust.title')}</h2>
        <dl className="flow-list grid gap-x-10 gap-y-9 sm:grid-cols-2">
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
    <article className={`flow flex flex-col overflow-hidden rounded-[1.75rem] text-paper ${className}`}>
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
      <Hero />
      <Hiring total={search.data?.total} />
      <LatestJobs data={search.data} loading={search.isLoading} />
      <Why />
      <PracticeStory />
      <LevavId />
      <BehindTheScenes />
      <QuickWork />
      <Rules />
      <Doors />
    </div>
  );
}
