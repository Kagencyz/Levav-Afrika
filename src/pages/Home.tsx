import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ArrowRight, ArrowUpRight, BadgeCheck, Clock, FileCheck2, Search } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { LISTING_LIFETIME_DAYS } from '@api/lib/jobsCatalog';
import { formatSalary, locationLabel, postedLabel } from '@/components/jobs/jobUi';
import { RevealText } from '@/components/motion/RevealText';
import { PeopleStrip } from '@/components/brand/PeopleMosaic';
import { Reveal, RevealItem, RevealList } from '@/components/motion/Reveal';
import { PEOPLE, TOOL_PHOTOS, type PersonPhoto } from '@/assets/people';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

/** Every photograph the hero rotates through: all young people, all owner-supplied. */
const HERO_PHOTOS: PersonPhoto[] = [...PEOPLE, ...TOOL_PHOTOS];
/** One photograph holds for this long, then fades to the next. Slow on purpose. */
const HOLD_PHOTO_MS = 7000;
/** Panels start at different times so the three never change together. */
const PANEL_DELAYS = [0, 2300, 4600];

/* ╔══════════════════════════════════════════════════════════════════╗
   ║  LANDING — Copper & Malachite (PDR-0019)                          ║
   ║  Editorial, type-led layout: oversized tight display type, mono  ║
   ║  index labels, hairline rules, pill buttons. Two doors: jobs for  ║
   ║  people looking for work, QuickWork for short paid tasks. Every  ║
   ║  number on this page comes from a live query — nothing is a       ║
   ║  marketing figure. QuickWork talent cards stay behind sign-in.    ║
   ╚══════════════════════════════════════════════════════════════════╝ */

const shell = 'mx-auto w-full max-w-[1400px] px-5 sm:px-8';

const QUICK_SEARCHES = [
  { key: 'landing.quick.remote', to: '/opportunities?mode=remote' },
  { key: 'landing.quick.lusaka', to: '/opportunities?province=Lusaka' },
  { key: 'landing.quick.copperbelt', to: '/opportunities?province=Copperbelt' },
  { key: 'landing.quick.internship', to: '/opportunities?type=internship' },
] as const;

const TOOLS = [
  { title: 'landing.tools.profile.title', body: 'landing.tools.profile.body', action: 'landing.tools.profile.action', to: '/profile/create' },
  { title: 'landing.tools.cv.title', body: 'landing.tools.cv.body', action: 'cv.entry', to: '/cv' },
  { title: 'landing.tools.wri.title', body: 'landing.tools.wri.body', action: 'wri.entry', to: '/wri' },
] as const;

function SectionHead({ label, title, action, id }: { label: string; title: string; action?: React.ReactNode; id?: string }) {
  return (
    <div className="border-t border-ink pt-5">
      <p className="label-mono text-ink-muted">{label}</p>
      <div className="mt-6 flex flex-wrap items-end justify-between gap-6">
        <RevealText
          id={id}
          text={title}
          className="max-w-4xl font-display text-[clamp(2.25rem,6vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.04em] text-balance"
        />
        {action}
      </div>
    </div>
  );
}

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
        <span aria-hidden="true" className="ml-[0.06em] inline-block h-[0.82em] w-[0.07em] translate-y-[0.06em] bg-copper motion-safe:animate-pulse" />
      </span>
    </span>
  );
}

/** One panel of the backdrop: a slow crossfade and a barely-there zoom, one photograph after another. */
function BackdropPanel({ photos, start, delay }: { photos: PersonPhoto[]; start: number; delay: number }) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(start % photos.length);

  useEffect(() => {
    if (reduceMotion || photos.length < 2) return;
    let interval: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      interval = setInterval(() => setIndex((i) => (i + 1) % photos.length), HOLD_PHOTO_MS);
    }, delay);
    return () => {
      clearTimeout(first);
      if (interval) clearInterval(interval);
    };
  }, [reduceMotion, photos.length, delay]);

  const photo = photos[index] ?? photos[0]!;
  return (
    <div className="relative h-full overflow-hidden">
      <AnimatePresence initial={false}>
        <motion.img
          key={photo.small}
          src={photo.small}
          srcSet={photo.large === photo.small ? undefined : `${photo.small} 640w, ${photo.large} ${photo.largeWidth}w`}
          sizes="(min-width: 640px) 33vw, 100vw"
          alt=""
          width={640}
          height={800}
          loading="lazy"
          decoding="async"
          style={{ objectPosition: photo.focus ?? '50% 30%' }}
          initial={reduceMotion ? false : { opacity: 0, scale: 1 }}
          animate={reduceMotion ? { opacity: 1, scale: 1 } : { opacity: 1, scale: 1.05 }}
          exit={{ opacity: 0 }}
          transition={{ opacity: { duration: 2.4, ease: 'easeInOut' }, scale: { duration: HOLD_PHOTO_MS / 1000 + 2.4, ease: 'linear' } }}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </AnimatePresence>
    </div>
  );
}

/** Full-bleed opening: three photographs under a solid ink scrim, a typed headline and search. */
function FullHero({ total }: { total: number | undefined }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/opportunities?q=${encodeURIComponent(q)}` : '/opportunities');
  };

  return (
    <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-ink text-paper">
      <div aria-hidden="true" className="absolute inset-0 -z-10 grid grid-cols-1 gap-px bg-ink sm:grid-cols-3">
        {PANEL_DELAYS.map((delay, i) => (
          <div key={delay} className={i > 0 ? 'hidden sm:block' : ''}>
            <BackdropPanel photos={HERO_PHOTOS} start={i * 2} delay={delay} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-ink/90" />

      <div className={`${shell} flex min-h-[88svh] flex-col justify-end pb-28 pt-16 sm:pb-16 sm:pt-32`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="label-mono text-paper/70">{t('landing.eyebrow')}</p>
          {total !== undefined && total > 0 && (
            <p className="label-mono inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2 text-ink" aria-live="polite">
              <span className="h-2 w-2 rounded-full bg-malachite" aria-hidden="true" />
              {total === 1 ? t('landing.hero.count.one') : t('landing.hero.count', { count: total.toLocaleString('en-ZM') })}
            </p>
          )}
        </div>

        <h1 id="hero-title" className="mt-8 font-display sm:mt-12 text-[clamp(2.75rem,12vw,8.5rem)] font-semibold leading-[0.9] tracking-[-0.05em] text-balance">
          <span className="block">{t('landing.hero.lead')}</span>
          <span className="block text-[#E08A4F]">
            <TypedPhrase />
          </span>
        </h1>

        <p className="mt-5 max-w-xl text-lg leading-relaxed text-paper/80 sm:mt-8 sm:text-xl">{t('landing.hero.body')}</p>

        <form onSubmit={onSubmit} role="search" className="mt-8 flex sm:mt-12 items-center gap-3 border-b-2 border-paper/70 pb-3 focus-within:border-copper">
          <label htmlFor="landing-search" className="sr-only">{t('jobs.search.placeholder')}</label>
          <Search size={24} aria-hidden="true" className="shrink-0 text-paper/70" />
          <input
            id="landing-search"
            type="search"
            enterKeyHint="search"
            maxLength={120}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t('jobs.search.placeholder')}
            className="min-w-0 flex-1 bg-transparent font-display text-xl tracking-tight text-paper outline-none placeholder:text-paper/60 sm:text-2xl"
          />
          <button type="submit" className="btn-copper shrink-0">
            <span className="hidden sm:inline">{t('jobs.search.action')}</span>
            <ArrowRight size={18} aria-hidden="true" />
            <span className="sr-only sm:hidden">{t('jobs.search.action')}</span>
          </button>
        </form>

        <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-6">
          <span className="label-mono mr-1 text-paper/70">{t('landing.hero.quick')}</span>
          {QUICK_SEARCHES.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              className="inline-flex min-h-10 items-center rounded-full border border-paper/40 px-4 text-sm text-paper transition-colors hover:bg-paper hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
            >
              {t(item.key)}
            </Link>
          ))}
        </div>

        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-1 sm:mt-6">
          <Link to="/employer/jobs" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-paper px-5 text-sm font-medium text-paper transition-colors hover:bg-paper hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper">
            {t('landing.hero.employer')} <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
          <a href="#quickwork" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-paper underline decoration-paper/50 underline-offset-4 hover:decoration-paper">
            {t('landing.hero.quickwork')} <ArrowRight size={16} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

function Hero({ total }: { total: number | undefined }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    const q = query.trim();
    navigate(q ? `/opportunities?q=${encodeURIComponent(q)}` : '/opportunities');
  };

  const liveCount = total !== undefined && total > 0 ? (
    <p className="label-mono inline-flex items-center gap-2 text-malachite" aria-live="polite">
      <span className="h-2 w-2 rounded-full bg-malachite" aria-hidden="true" />
      {total === 1 ? t('landing.hero.count.one') : t('landing.hero.count', { count: total.toLocaleString('en-ZM') })}
    </p>
  ) : null;

  const searchBlock = (
    <>
      <form onSubmit={onSubmit} role="search" className="flex items-center gap-3 border-b-2 border-ink pb-3 focus-within:border-copper">
        <label htmlFor="landing-search" className="sr-only">{t('jobs.search.placeholder')}</label>
        <Search size={24} aria-hidden="true" className="shrink-0 text-ink-muted" />
        <input
          id="landing-search"
          type="search"
          enterKeyHint="search"
          maxLength={120}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('jobs.search.placeholder')}
          className="min-w-0 flex-1 bg-transparent font-display text-xl tracking-tight text-ink outline-none placeholder:text-ink-muted/70 sm:text-2xl"
        />
        <button type="submit" className="btn-copper shrink-0">
          <span className="hidden sm:inline">{t('jobs.search.action')}</span>
          <ArrowRight size={18} aria-hidden="true" />
          <span className="sr-only sm:hidden">{t('jobs.search.action')}</span>
        </button>
      </form>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <span className="label-mono mr-1 text-ink-muted">{t('landing.hero.quick')}</span>
        {QUICK_SEARCHES.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            className="inline-flex min-h-10 items-center rounded-full border border-rule px-4 text-sm text-ink transition-colors hover:border-ink hover:bg-ink hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-copper"
          >
            {t(item.key)}
          </Link>
        ))}
      </div>

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-1">
        <Link
          to="/employer/jobs"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-malachite underline decoration-malachite/40 underline-offset-4 hover:decoration-malachite"
        >
          {t('landing.hero.employer')} <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
        <a
          href="#quickwork"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-copper-deep underline decoration-copper-deep/40 underline-offset-4 hover:decoration-copper-deep"
        >
          {t('landing.hero.quickwork')} <ArrowRight size={16} aria-hidden="true" />
        </a>
      </div>
    </>
  );

  if (PEOPLE.length >= 3) return <FullHero total={total} />;

  return (
    <section className={`${shell} pb-16 pt-10 sm:pb-24 sm:pt-16`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="label-mono text-ink-muted">{t('landing.eyebrow')}</p>
        {liveCount}
      </div>

      <RevealText
        as="h1"
        trigger="mount"
        sheen
        delay={0.15}
        text={t('landing.hero.title')}
        className="mt-8 font-display text-[clamp(3.1rem,11.5vw,10.5rem)] font-semibold leading-[0.9] tracking-[-0.05em] text-balance"
      />

      <div className="mt-10 grid grid-cols-1 gap-10 border-t border-rule pt-8 lg:mt-14 lg:grid-cols-12 lg:gap-8">
        <Reveal trigger="mount" delay={0.55} className="lg:col-span-4">
          <p className="text-lg leading-relaxed text-ink-muted">{t('landing.hero.body')}</p>
        </Reveal>

        <Reveal trigger="mount" delay={0.7} className="lg:col-span-7 lg:col-start-6">
          {searchBlock}
        </Reveal>
      </div>
    </section>
  );
}

type SearchData = inferRouterOutputs<AppRouter>['jobs']['search'];

function LatestJobs({ data, loading }: { data: SearchData | undefined; loading: boolean }) {
  const jobs = data?.items.slice(0, 6) ?? [];
  return (
    <section className={`${shell} py-16 sm:py-24`} aria-labelledby="latest-heading">
      <SectionHead
        label={t('landing.latest.label')}
        title={t('landing.latest.title')}
        action={
          <Link to="/opportunities" className="btn-outline-ink text-ink hover:bg-ink hover:text-paper">
            {t('landing.latest.all')} <ArrowRight size={16} aria-hidden="true" />
          </Link>
        }
      />
      <span id="latest-heading" className="sr-only">{t('landing.latest.title')}</span>

      {loading && (
        <ul className="mt-10" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <li key={i} className="border-t border-rule py-7">
              <div className="h-7 w-2/3 animate-pulse rounded bg-rule/70" />
              <div className="mt-3 h-4 w-1/3 animate-pulse rounded bg-rule/50" />
            </li>
          ))}
        </ul>
      )}

      {!loading && jobs.length === 0 && (
        <p className="mt-10 max-w-xl border-t border-rule pt-7 text-lg text-ink-muted">{t('landing.latest.empty')}</p>
      )}

      {jobs.length > 0 && (
        <RevealList className="mt-10 border-b border-rule">
          {jobs.map((job) => {
            const salary = formatSalary(job);
            return (
              <RevealItem key={job.id} className="border-t border-rule">
                <Link
                  to={`/jobs/${job.id}`}
                  className="group -mx-5 grid gap-x-6 gap-y-2 px-5 py-6 transition-colors duration-300 hover:bg-ink hover:text-paper focus-visible:bg-ink focus-visible:text-paper focus-visible:outline-none sm:-mx-8 sm:px-8 md:grid-cols-12 md:items-center"
                >
                  <span className="font-display text-2xl font-medium leading-tight tracking-[-0.03em] sm:text-3xl md:col-span-6">
                    {job.title}
                  </span>
                  <span className="text-sm text-ink-muted group-hover:text-paper/70 group-focus-visible:text-paper/70 md:col-span-3">
                    <span className="inline-flex items-center gap-1">
                      {job.employerName}
                      {job.employerVerified && (
                        <BadgeCheck size={14} className="text-malachite group-hover:text-copper-light" aria-label={t('jobs.card.verified')} />
                      )}
                    </span>
                    <span className="label-mono mt-1 block text-[0.7rem]">{locationLabel(job)} · {postedLabel(job.publishedAt)}</span>
                  </span>
                  <span className="flex items-center justify-between gap-4 md:col-span-3 md:justify-end">
                    <span className="text-sm font-medium">{salary ?? <span className="text-ink-muted group-hover:text-paper/65">{t('jobs.card.salary.notStated')}</span>}</span>
                    <ArrowUpRight
                      size={22}
                      aria-hidden="true"
                      className="shrink-0 text-copper-deep transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-copper-light"
                    />
                  </span>
                </Link>
              </RevealItem>
            );
          })}
        </RevealList>
      )}
    </section>
  );
}

/** QuickWork: short paid tasks. Explains both sides; the live talent cards are behind sign-in. */
function QuickWork() {
  const { isAuthenticated, isLoading } = useAuth();
  const sides = [
    { mark: '01', title: t('landing.quickwork.business.title'), body: t('landing.quickwork.business.body'), cta: { to: '/quickwork', label: t('landing.quickwork.business.cta') }, primary: true },
    { mark: '02', title: t('landing.quickwork.talent.title'), body: t('landing.quickwork.talent.body'), cta: { to: '/quickwork?tab=mine', label: t('landing.quickwork.talent.cta') }, primary: false },
  ];
  const rules = [
    { icon: BadgeCheck, text: t('landing.quickwork.rule.verified') },
    { icon: FileCheck2, text: t('landing.quickwork.rule.pledge') },
    { icon: Clock, text: t('landing.quickwork.rule.done') },
  ];
  return (
    <section id="quickwork" aria-labelledby="quickwork-heading" className="scroll-mt-24">
      <div className={`${shell} py-16 sm:py-24`}>
        <SectionHead id="quickwork-heading" label={t('landing.quickwork.label')} title={t('landing.quickwork.title')} />
        <p className="mt-6 max-w-2xl text-lg leading-relaxed text-ink-muted">{t('landing.quickwork.body')}</p>

        <div className="mt-12 grid gap-12 md:grid-cols-2 md:gap-8">
          {sides.map((side, index) => (
            <Reveal key={side.mark} delay={index * 0.12} className="border-t border-ink pt-6">
              <p className="label-mono text-copper-deep">{side.mark}</p>
              <h3 className="mt-4 font-display text-3xl font-medium tracking-[-0.03em]">{side.title}</h3>
              <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-muted">{side.body}</p>
              <Link to={side.cta.to} className={side.primary ? 'btn-copper mt-8' : 'btn-outline-ink mt-8 text-ink hover:bg-ink hover:text-paper'}>
                {side.cta.label} <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </Reveal>
          ))}
        </div>

        <ul className="mt-14 grid gap-x-8 border-t border-rule sm:grid-cols-3">
          {rules.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 border-b border-rule py-5 text-base text-ink sm:border-b-0">
              <Icon size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-malachite" />
              <span>{text}</span>
            </li>
          ))}
        </ul>
        {!isLoading && !isAuthenticated && <p className="mt-6 text-sm text-ink-muted">{t('landing.quickwork.signin')}</p>}
      </div>
    </section>
  );
}

function HowItWorks({ featuredFrom }: { featuredFrom: { amount: number; days: number } | undefined }) {
  const columns = [
    { mark: 'A', title: t('landing.how.seekers.title'), body: t('landing.how.seekers.body'), cta: { to: '/opportunities', label: t('landing.cta.seeker') } },
    {
      mark: 'B',
      title: t('landing.how.employers.title'),
      body: t('landing.how.employers.body'),
      note: featuredFrom ? t('landing.how.employers.price', { amount: featuredFrom.amount.toLocaleString('en-ZM'), days: featuredFrom.days }) : undefined,
      cta: { to: '/employer/jobs', label: t('landing.cta.employer') },
    },
  ];
  return (
    <section className={`${shell} py-16 sm:py-24`}>
      <SectionHead label={t('landing.how.label')} title={t('landing.how.title')} />
      <div className="mt-12 grid gap-12 md:grid-cols-2 md:gap-8">
        {columns.map((column, index) => (
          <Reveal key={column.mark} delay={index * 0.12} className="border-t border-rule pt-6">
            <p className="font-display text-6xl font-semibold leading-none tracking-[-0.05em] text-copper-deep">{column.mark}</p>
            <h3 className="mt-6 font-display text-3xl font-medium tracking-[-0.03em]">{column.title}</h3>
            <p className="mt-4 max-w-md text-lg leading-relaxed text-ink-muted">{column.body}</p>
            {column.note && <p className="label-mono mt-4 text-malachite">{column.note}</p>}
            <Link to={column.cta.to} className="btn-outline-ink mt-8 text-ink hover:bg-ink hover:text-paper">
              {column.cta.label} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Reveal>
        ))}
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
  ];
  return (
    <section className="bg-ink text-paper">
      <div className={`${shell} py-20 sm:py-28`}>
        <div className="border-t border-paper/80 pt-5">
          <p className="label-mono text-paper/65">{t('landing.trust.label')}</p>
          <RevealText
            text={t('landing.trust.title')}
            className="mt-6 max-w-4xl font-display text-[clamp(2.25rem,6vw,5.25rem)] font-semibold leading-[0.95] tracking-[-0.04em] text-balance"
          />
        </div>
        <RevealList as="ol" className="mt-14 grid gap-x-8 sm:grid-cols-2">
          {rules.map((rule, index) => (
            <RevealItem key={rule.title} className="border-t border-paper/15 py-8">
              <p className="label-mono text-copper-light">{String(index + 1).padStart(2, '0')}</p>
              <h3 className="mt-3 font-display text-2xl font-medium tracking-[-0.03em] sm:text-3xl">{rule.title}</h3>
              <p className="mt-3 max-w-md text-base leading-relaxed text-paper/70">{rule.body}</p>
            </RevealItem>
          ))}
        </RevealList>
      </div>
    </section>
  );
}

function Tools() {
  return (
    <section className={`${shell} py-16 sm:py-24`}>
      <div className="grid grid-cols-1 items-end gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <SectionHead label={t('landing.tools.label')} title={t('landing.tools.title')} />
          <p className="mt-6 max-w-xl text-lg text-ink-muted">{t('landing.tools.body')}</p>
        </div>
        <Reveal className="mx-auto w-full max-w-[460px] lg:col-span-5">
          <PeopleStrip photos={TOOL_PHOTOS} priority={false} sizes="(min-width: 1024px) 150px, 33vw" />
        </Reveal>
      </div>
      <RevealList className="mt-10 border-b border-rule">
        {TOOLS.map((tool) => (
          <RevealItem key={tool.to} className="grid gap-3 border-t border-rule py-7 md:grid-cols-12 md:items-center">
            <h3 className="font-display text-2xl font-medium tracking-[-0.03em] sm:text-3xl md:col-span-4">{t(tool.title)}</h3>
            <p className="text-base leading-relaxed text-ink-muted md:col-span-5">{t(tool.body)}</p>
            <span className="md:col-span-3 md:text-right">
              <Link
                to={tool.to}
                className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-copper-deep underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
              >
                {t(tool.action)}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </span>
          </RevealItem>
        ))}
      </RevealList>
    </section>
  );
}

const EMPLOYER_ROWS = [
  { title: 'landing.employers.talent.title', body: 'landing.employers.talent.body', action: 'landing.employers.talent.cta', to: '/talent' },
  { title: 'landing.how.employers.title', body: 'landing.how.employers.body', action: 'landing.cta.employer', to: '/employer/jobs' },
  { title: 'landing.quickwork.business.title', body: 'landing.quickwork.business.body', action: 'landing.quickwork.business.cta', to: '/quickwork' },
] as const;

/** For employers: the same rhythm as Tools, so the two sides of the market read as equals. */
function Employers() {
  return (
    <section className={`${shell} py-16 sm:py-24`}>
      <div className="grid grid-cols-1 items-end gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-7">
          <SectionHead label={t('landing.employers.label')} title={t('landing.employers.title')} />
          <p className="mt-6 max-w-xl text-lg text-ink-muted">{t('landing.employers.body')}</p>
        </div>
      </div>
      <RevealList className="mt-10 border-b border-rule">
        {EMPLOYER_ROWS.map((row) => (
          <RevealItem key={row.to} className="grid gap-3 border-t border-rule py-7 md:grid-cols-12 md:items-center">
            <h3 className="font-display text-2xl font-medium tracking-[-0.03em] sm:text-3xl md:col-span-4">{t(row.title)}</h3>
            <p className="text-base leading-relaxed text-ink-muted md:col-span-5">{t(row.body)}</p>
            <span className="md:col-span-3 md:text-right">
              <Link
                to={row.to}
                className="inline-flex min-h-11 items-center gap-2 text-base font-medium text-copper-deep underline-offset-4 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper"
              >
                {t(row.action)}
                <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </span>
          </RevealItem>
        ))}
      </RevealList>
    </section>
  );
}

function FinalCall() {
  return (
    <section className={`${shell} pb-24 pt-8 sm:pb-32`}>
      <div className="border-t border-ink pt-10">
        <RevealText
          text={t('landing.cta.title')}
          sheen
          className="font-display text-[clamp(2.75rem,9vw,8.5rem)] font-semibold leading-[0.9] tracking-[-0.05em] text-balance"
        />
        <div className="mt-10 flex flex-col gap-3 sm:flex-row">
          <Link to="/opportunities" className="btn-copper px-8 py-3 text-base">
            {t('landing.cta.seeker')} <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link to="/employer/jobs" className="btn-outline-ink px-8 py-3 text-base text-ink hover:bg-ink hover:text-paper">
            {t('landing.cta.employer')}
          </Link>
          <Link to="/quickwork" className="btn-outline-ink px-8 py-3 text-base text-ink hover:bg-ink hover:text-paper">
            {t('landing.cta.quickwork')}
          </Link>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const search = trpc.jobs.search.useQuery({}, { staleTime: 60_000 });
  const meta = trpc.jobs.meta.useQuery(undefined, { staleTime: 5 * 60_000 });
  const cheapest = meta.data?.plans.reduce<{ amount: number; days: number } | undefined>(
    (best, plan) => (!best || plan.amount < best.amount ? { amount: plan.amount, days: plan.days } : best),
    undefined,
  );

  return (
    <div className="bg-paper text-ink">
      <Hero total={search.data?.total} />
      <LatestJobs data={search.data} loading={search.isLoading} />
      <QuickWork />
      <HowItWorks featuredFrom={cheapest} />
      <Rules />
      <Tools />
      <Employers />
      <FinalCall />
    </div>
  );
}
