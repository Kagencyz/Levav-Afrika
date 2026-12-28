// PDR-0057: the front page jobs. One card for each employer; the row glides to the next card, rests, and goes round.
import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react';
import { Link } from 'react-router';
import { useReducedMotion } from 'framer-motion';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { t } from '@/copy';
import { employerLogoUrl } from '@/lib/employerLogos';
import { formatDate, formatSalary, label, locationLabel, postedLabel } from '@/components/jobs/jobUi';
import { EmployerLogo } from '@/components/jobs/EmployerLogo';

export type HiringEmployer = inferRouterOutputs<AppRouter>['jobs']['employerRows'][number];

const REST_MS = 4500;
const GLIDE_MS = 1400;
/** After a swipe, leave the person alone for a while. */
const HANDS_OFF_MS = 9000;
const CARDS = 12;
const TINTS = ['bg-[#FBE3D0]', 'bg-[#D8EDE3]', 'bg-[#E4E1F5]', 'bg-[#FAEDC4]', 'bg-[#D9E9F5]', 'bg-[#F7DDE3]'];

const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2';
const control = `${round} border border-paper/40 text-paper hover:bg-paper/10 focus-visible:outline-copper-light`;

function Card({ employer, tint, role, onNext, copy }: { employer: HiringEmployer; tint: string; role: number; onNext: () => void; copy: boolean }) {
  const job = employer.jobs[role] ?? employer.jobs[0]!;
  const salary = formatSalary(job);
  const [now] = useState(() => Date.now());
  const featured = Boolean(job.featuredUntil && new Date(job.featuredUntil).getTime() > now);
  const tab = copy ? -1 : undefined;
  return (
    <div className="flex h-full flex-col rounded-[1.75rem] bg-white p-2 text-ink">
      <div className={`flex h-[19.5rem] flex-col rounded-[1.35rem] p-5 ${tint}`}>
        <div className="flex items-start justify-between gap-3">
          <EmployerLogo name={employer.name} className="h-[5.5rem] w-[5.5rem] rounded-[1.25rem] border-0 [&>img]:p-2" />
          <span className="flex flex-col items-end gap-2 text-sm">
            <span className="rounded-full bg-white px-3 py-1.5">{job.closesAt ? t('jobs.card.closes', { date: formatDate(job.closesAt) }) : postedLabel(job.publishedAt)}</span>
            {featured && <span className="rounded-full bg-ink px-3 py-1.5 text-paper">{t('jobs.search.featured')}</span>}
          </span>
        </div>
        <div className="mt-auto flex items-end justify-between gap-3">
          <div className="min-w-0" aria-live={copy ? undefined : 'polite'}>
            <p className="truncate text-sm font-medium">{employer.name}</p>
            <p key={job.id} className="page-enter mt-1 line-clamp-3 pb-1 font-display text-[1.65rem] font-semibold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere]">{job.title}</p>
          </div>
          {employer.jobs.length > 1 && (
            <button type="button" tabIndex={tab} onClick={onNext} aria-label={t('landing.employers.row.next', { employer: employer.name })} className={`${round} bg-white hover:bg-ink hover:text-white focus-visible:outline-ink`}>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between gap-3">
          <ul className="flex flex-wrap gap-2 text-sm">
            {[label('jobs.type', job.employmentType), label('jobs.seniority', job.seniority)].map((tag) => <li key={tag} className="rounded-full border border-ink/25 px-3 py-1">{tag}</li>)}
          </ul>
          {employer.jobs.length > 1 && (
            <span aria-hidden="true" className="flex shrink-0 gap-1.5">
              {employer.jobs.map((item, i) => <span key={item.id} className={`h-1.5 w-1.5 rounded-full ${i === role ? 'bg-ink' : 'bg-ink/25'}`} />)}
            </span>
          )}
        </div>
      </div>
      <div className="flex min-h-[4.75rem] items-center justify-between gap-3 px-3 py-2">
        <div className="min-w-0 text-sm">
          <p className="font-semibold leading-snug">{salary ?? locationLabel(job)}</p>
          {employer.open > 1
            ? <Link tabIndex={tab} to={`/opportunities?q=${encodeURIComponent(employer.name)}`} className="inline-flex min-h-6 items-center text-ink-muted underline decoration-ink/25 underline-offset-4 hover:text-ink">{t('landing.employers.row.all', { count: employer.open })}<span className="sr-only">: {employer.name}</span></Link>
            : <p className="truncate text-ink-muted">{salary ? locationLabel(job) : label('jobs.workMode', job.workMode)}</p>}
        </div>
        <Link tabIndex={tab} to={`/jobs/${job.id}`} className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition-colors hover:bg-copper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
          {t('landing.jobs.view')}<span className="sr-only">: {job.title}, {employer.name}</span>
        </Link>
      </div>
    </div>
  );
}

export function HiringCarousel({ employers, total }: { employers: HiringEmployer[]; total: number | undefined }) {
  const reduceMotion = useReducedMotion();
  // Paid adverts, then employers with a logo, then the rest; the server's order (newest first) holds within each.
  const cards = useMemo(() => {
    const now = Date.now();
    const rank = (e: HiringEmployer) => (e.jobs.some((job) => job.featuredUntil && new Date(job.featuredUntil).getTime() > now) ? 0 : employerLogoUrl(e.name) ? 1 : 2);
    return [...employers].sort((a, b) => rank(a) - rank(b)).slice(0, CARDS);
  }, [employers]);
  // Two copies of the row, so it goes round without running back. The second one is hidden from screen readers and the keyboard.
  const loops = cards.length > 3;
  const [roles, setRoles] = useState<Record<string, number>>({});
  const [stopped, setStopped] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const frame = useRef(0);
  const goal = useRef<number | null>(null);
  const touching = useRef(false);
  const [overflows, setOverflows] = useState(false);
  const busyUntil = useRef(0);
  const hovering = useRef(false);
  const visible = useRef(false);
  // There is no pause button (owner, 27 Dec 2026), so using an arrow stops the row for good.
  const playing = loops && !reduceMotion && !stopped;

  const glide = useCallback((direction: 1 | -1) => {
    const el = list.current;
    const first = el?.children[0] as HTMLElement | undefined;
    const second = el?.children[1] as HTMLElement | undefined;
    if (!el || !first || !second) return;
    cancelAnimationFrame(frame.current);
    const step = second.offsetLeft - first.offsetLeft;
    const lap = loops ? step * cards.length : 0;
    let from = el.scrollLeft;
    // Count from the card already being moved to, so quick presses add up instead of repeating one.
    let to = (goal.current ?? Math.round(from / step) * step) + direction * step;
    if (lap && from >= lap && to >= lap) { from -= lap; to -= lap; }
    if (lap && to < 0) { from += lap; to += lap; }
    to = Math.max(0, Math.min(to, Math.floor((el.scrollWidth - el.clientWidth) / step) * step));
    goal.current = to;
    // The second copy looks the same but is hidden from screen readers, so the row never rests on it.
    const land = () => { goal.current = null; if (lap && el.scrollLeft >= lap - 1) el.scrollLeft -= lap; el.style.scrollSnapType = ''; };
    // Snapping fights a slow glide, so it rests while the row moves.
    el.style.scrollSnapType = 'none';
    el.scrollLeft = from;
    if (reduceMotion) { el.scrollLeft = to; land(); return; }
    const begun = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - begun) / GLIDE_MS);
      el.scrollLeft = from + (to - from) * (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2);
      if (p < 1) frame.current = requestAnimationFrame(tick);
      else land();
    };
    frame.current = requestAnimationFrame(tick);
  }, [cards.length, loops, reduceMotion]);

  useEffect(() => {
    const el = list.current;
    if (!el) return undefined;
    const watch = new IntersectionObserver(([entry]) => { visible.current = Boolean(entry?.isIntersecting); }, { threshold: 0.4 });
    watch.observe(el);
    // Few employers on a wide screen: nothing to move, so no arrows.
    const size = new ResizeObserver(() => setOverflows(el.scrollWidth > el.clientWidth + 8));
    size.observe(el);
    return () => { watch.disconnect(); size.disconnect(); cancelAnimationFrame(frame.current); };
  }, []);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setInterval(() => {
      const el = list.current;
      if (!el || document.hidden || !visible.current || hovering.current || touching.current || Date.now() < busyUntil.current || el.contains(document.activeElement)) return;
      glide(1);
    }, REST_MS + GLIDE_MS);
    return () => clearInterval(timer);
  }, [playing, glide]);

  /** A finger or a wheel takes over at once. */
  const takeOver = () => {
    busyUntil.current = Date.now() + HANDS_OFF_MS;
    cancelAnimationFrame(frame.current);
    goal.current = null;
    if (list.current) list.current.style.scrollSnapType = '';
  };
  /** The keyboard reached a card, perhaps while the row was moving: stop, and bring that card fully into view. */
  const settleOn = (event: FocusEvent<HTMLUListElement>) => {
    const el = list.current;
    const card = event.target.closest('li[data-card]') as HTMLElement | null;
    if (!el || !card || !event.target.matches(':focus-visible')) return;
    takeOver();
    const { left, right } = card.getBoundingClientRect();
    if (left < 0 || right > el.clientWidth) el.scrollLeft = card.offsetLeft - (el.children[0] as HTMLElement).offsetLeft;
  };
  const press = (direction: 1 | -1) => { setStopped(true); glide(direction); };

  if (cards.length === 0) return null;
  const row = (copy: boolean) => cards.map((employer, i) => (
    <li data-card key={`${copy}-${employer.name}`} aria-hidden={copy || undefined} className="w-[84vw] max-w-[21.5rem] shrink-0 snap-start sm:w-[21.5rem]">
      <Card
        employer={employer}
        tint={TINTS[i % TINTS.length]!}
        role={(roles[employer.name] ?? 0) % employer.jobs.length}
        onNext={() => { setStopped(true); setRoles((now) => ({ ...now, [employer.name]: ((now[employer.name] ?? 0) + 1) % employer.jobs.length })); }}
        copy={copy}
      />
    </li>
  ));
  return (
    <section aria-labelledby="employers-heading" className="overflow-hidden bg-[#0A4738] pb-12 pt-10 text-paper sm:pb-20 sm:pt-16">
      <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center gap-x-4 gap-y-4 px-5 sm:px-8">
          <h2 id="employers-heading" className="w-full font-display text-[clamp(2.25rem,4.6vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] sm:w-auto">{t('landing.employers.title')}</h2>
          {total !== undefined && <Link to="/opportunities" className="inline-flex min-h-11 items-center rounded-full border border-paper/40 px-4 font-medium hover:bg-paper/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper-light">{total === 1 ? t('landing.employers.one') : t('landing.employers.count', { count: total.toLocaleString('en-ZM') })}</Link>}
        {overflows && (
          <div className="ml-auto flex gap-2">
            <button type="button" className={control} aria-label={t('landing.jobs.back')} onClick={() => press(-1)}><ArrowLeft size={18} aria-hidden="true" /></button>
            <button type="button" className={control} aria-label={t('landing.jobs.next')} onClick={() => press(1)}><ArrowRight size={18} aria-hidden="true" /></button>
          </div>
        )}
      </div>
      <ul
        ref={list}
        onPointerEnter={(event) => { if (event.pointerType === 'mouse') hovering.current = true; }}
        onPointerLeave={() => { hovering.current = false; }}
        onTouchStart={() => { touching.current = true; takeOver(); }}
        onTouchEnd={() => { touching.current = false; takeOver(); }}
        onTouchCancel={() => { touching.current = false; takeOver(); }}
        onFocus={settleOn}
        onWheel={(event) => { if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) takeOver(); }}
        className="relative mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[max(1.25rem,calc((100vw-1240px)/2+2rem))] pb-1 [scroll-padding-inline:max(1.25rem,calc((100vw-1240px)/2+2rem))] [scrollbar-width:none] sm:mt-10 sm:gap-5 [&::-webkit-scrollbar]:hidden"
      >
        {row(false)}
        {loops && row(true)}
      </ul>
    </section>
  );
}
