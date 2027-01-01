// PDR-0052: read every letter, press once, and Levav emails each employer separately with the CV.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check, ChevronDown, CircleHelp, ExternalLink, FileText, Loader2, Send, X } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { LETTER_MAX, draftCoverLetter, type LetterProfile } from '@/lib/coverLetter';
import { plainRole } from '@/lib/letterWords';
import { keptLetters, stopsAll } from '@/lib/applyQueue';
import { errorMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { CheckLetter } from '@/components/jobs/CheckLetter';
import { PolishLetter } from '@/components/jobs/PolishLetter';
import { AgeConfirmation } from '@/components/AgeConfirmation';

export interface SendableJob {
  id: string;
  title: string;
  employerName: string;
  applyEmail: string | null;
  skills: string[];
  closesAt: string | Date | null;
  /** Tried before with no answer: only this exact email can be sent again. */
  repeats: { subject: string; letter: string } | null;
}
type State = 'ready' | 'waiting' | 'sending' | 'sent' | 'notSent' | 'unknown';
interface Item { subject: string; letter: string; state: State; error: string | null; final?: boolean }

const LETTER_MIN = 80;
const SUBJECT_MIN = 5;
const KNOWN = ['SEND_ALREADY_SENT', 'SEND_ALREADY_APPLIED', 'SEND_IN_PROGRESS', 'SEND_NO_ANSWER', 'SEND_UNCERTAIN', 'SEND_DAY_LIMIT', 'SEND_BUSY', 'SEND_FAILED', 'SEND_UNAVAILABLE', 'SEND_NOT_FOR_THIS_JOB', 'SEND_SAME_ADVERT', 'SEND_TOO_MANY_TRIES'];
/** Trying again would only bring the same answer. */
const FINAL = ['SEND_UNCERTAIN', 'SEND_SAME_ADVERT', 'SEND_ALREADY_APPLIED', 'SEND_TOO_MANY_TRIES', 'SEND_NOT_FOR_THIS_JOB'];
const say = (code: string) => (KNOWN.includes(code) ? t(`send.error.${code}` as CopyKey) : errorMessage({ message: code }));

function StateMark({ state }: { state: State }) {
  if (state === 'ready') return null;
  const look = {
    waiting: { icon: null, tone: 'text-ink/70' },
    sending: { icon: <Loader2 size={16} className="animate-spin" aria-hidden="true" />, tone: 'text-ink' },
    sent: { icon: <Check size={16} strokeWidth={2.5} aria-hidden="true" />, tone: 'text-malachite' },
    notSent: { icon: <X size={16} aria-hidden="true" />, tone: 'text-[#8A4316]' },
    unknown: { icon: <CircleHelp size={16} aria-hidden="true" />, tone: 'text-[#8A4316]' },
  }[state];
  return <span className={`inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold ${look.tone}`}>{look.icon}{t(`send.state.${state}` as CopyKey)}</span>;
}

export function SendTogether({ jobs: offered, profile, userId, left, others, overLimit, onDone, onOneByOne }: {
  jobs: SendableJob[];
  profile: LetterProfile;
  userId: string;
  left: number;
  /** Jobs that need the member's own steps, and email jobs beyond today's allowance. */
  others: number;
  overLimit: boolean;
  onDone: () => void;
  onOneByOne: () => void;
}) {
  const utils = trpc.useUtils();
  const send = trpc.applications.send.useMutation();
  // The list is fixed when the page opens: a refresh in the background must not move jobs mid-send.
  const [jobs, setJobs] = useState(offered);
  // Letters from an earlier visit or an earlier try: not freshly fitted from the main letter, so they must be read.
  const [earlier] = useState(() => new Set(offered.filter((job) => job.repeats || keptLetters.read(userId, job.id)).map((job) => job.id)));
  const [items, setItems] = useState<Record<string, Item>>(() => Object.fromEntries(offered.map((job) => {
    if (job.repeats) return [job.id, { ...job.repeats, state: 'unknown' as State, error: null }];
    const kept = keptLetters.read(userId, job.id);
    return [job.id, {
      subject: kept?.subject ?? t('send.email.subject', { role: plainRole(job.title), name: profile.name }).slice(0, 200),
      letter: kept?.letter ?? draftCoverLetter(profile, { role: job.title, employer: job.employerName, skills: job.skills }),
      state: 'ready' as State, error: null,
    }];
  })));
  const [open, setOpen] = useState<string | null>((profile.mainLetter ? offered.find((job) => earlier.has(job.id)) : offered[0])?.id ?? null);
  const [read, setRead] = useState(false);
  const [asked, setAsked] = useState(false);
  const [progress, setProgress] = useState<{ number: number; count: number } | null>(null);
  const [halted, setHalted] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);
  const busy = progress !== null;
  /** Nothing more can go now, so the send button would only repeat the refusal. */
  const blocked = halted !== null && halted !== 'AGE_CONFIRMATION_REQUIRED';
  const heading = useRef<HTMLHeadingElement>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; heading.current?.focus({ preventScroll: true }); return () => { alive.current = false; }; }, []);
  // Closing the page mid-way would leave the rest unsent.
  useEffect(() => {
    if (!busy) return undefined;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [busy]);
  useEffect(() => { if (finished || halted) { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView({ block: 'center' }); } }, [finished, halted]);

  const patch = (id: string, change: Partial<Item>) => setItems((now) => ({ ...now, [id]: { ...now[id]!, ...change } }));
  const edit = (id: string, change: Partial<Pick<Item, 'subject' | 'letter'>>) => {
    const next = { ...items[id]!, ...change };
    keptLetters.write(userId, id, { subject: next.subject, letter: next.letter });
    patch(id, { ...change, error: null });
    // A changed letter has to be read again.
    setRead(false);
  };
  const toSend = jobs.filter((job) => items[job.id]!.state !== 'sent' && !items[job.id]!.final);
  const sentCount = jobs.filter((job) => items[job.id]!.state === 'sent').length;
  /** PDR-0056: every letter here is the member's own main letter, so they confirm the jobs instead of each letter. */
  const fitted = Boolean(profile.mainLetter) && !toSend.some((job) => earlier.has(job.id));
  const problem = (item: Item) => (item.subject.trim().length < SUBJECT_MIN ? t('send.error.subject') : item.letter.trim().length < LETTER_MIN ? t('send.error.short') : item.letter.trim().length > LETTER_MAX ? t('send.error.long') : null);

  async function sendAll(list: SendableJob[]) {
    if (busy || list.length === 0) return;
    setAsked(true);
    if (!read) return;
    const broken = list.find((job) => problem(items[job.id]!));
    if (broken && items[broken.id]!.state !== 'unknown') { patch(broken.id, { error: problem(items[broken.id]!) }); setOpen(broken.id); const field = `${items[broken.id]!.subject.trim().length < SUBJECT_MIN ? 'subject' : 'letter'}-${broken.id}`; requestAnimationFrame(() => document.getElementById(field)?.focus()); return; }
    setHalted(null);
    setOpen(null);
    // The open letter folds away; without this the page would jump past the list.
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'center' });
    list.forEach((job) => patch(job.id, { state: 'waiting', error: null }));
    for (const [index, job] of list.entries()) {
      if (!alive.current) return;
      setProgress({ number: index + 1, count: list.length });
      patch(job.id, { state: 'sending' });
      const { subject, letter } = items[job.id]!;
      try {
        await send.mutateAsync({ jobId: job.id, subject: subject.trim(), letter: letter.trim() });
        patch(job.id, { state: 'sent' });
        keptLetters.clear(userId, job.id);
      } catch (error) {
        const { message = '', data } = error as { message?: string; data?: unknown };
        // No server answer at all: the send may still have gone through.
        const code = data ? message : 'SEND_NO_ANSWER';
        if (code === 'SEND_ALREADY_SENT') { patch(job.id, { state: 'sent' }); keptLetters.clear(userId, job.id); continue; }
        if (stopsAll(code)) {
          list.slice(index).forEach((rest) => patch(rest.id, { state: items[rest.id]!.state === 'unknown' ? 'unknown' : 'ready' }));
          setHalted(code);
          setProgress(null);
          return;
        }
        patch(job.id, { state: ['SEND_NO_ANSWER', 'SEND_UNCERTAIN', 'SEND_IN_PROGRESS'].includes(code) ? 'unknown' : 'notSent', error: say(code), final: FINAL.includes(code) });
      }
    }
    setProgress(null);
    setFinished(true);
  }

  const refresh = () => {
    void utils.jobs.trackerList.invalidate();
    void utils.jobs.getById.invalidate();
    void utils.dashboard.summary.invalidate();
    void utils.applications.invalidate();
  };
  const title = finished
    ? sentCount === 0 ? t(jobs.some((job) => items[job.id]!.state === 'unknown') ? 'send.done.unsure' : 'send.done.none') : sentCount === 1 ? t('send.done.title.one') : t('send.done.title', { count: sentCount })
    : jobs.length === 1 ? t('send.title.one') : t('send.title');
  const status = useMemo(() => (progress ? t('send.working', progress) : ''), [progress]);

  return (
    <section aria-labelledby="send-title" className="mt-8">
      <h2 id="send-title" ref={heading} tabIndex={-1} className="font-display text-3xl font-semibold leading-tight tracking-[-0.03em] text-ink focus:outline-none sm:text-4xl">{title}</h2>
      <p role="status" className={busy ? 'mt-4 text-lg font-semibold text-ink' : 'sr-only'}>{status}</p>
      {busy && <p className="mt-1 text-ink/80">{t('send.keepOpen')}</p>}
      {halted && (halted === 'AGE_CONFIRMATION_REQUIRED'
        ? <div className="mt-5"><AgeConfirmation onConfirmed={() => setHalted(null)} /></div>
        : <p role="alert" className="mt-4 max-w-xl text-lg font-semibold text-[#8A4316]">{say(halted)}</p>)}
      {busy || blocked ? null : finished ? (
        <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink/80">{sentCount > 0 ? t('send.done.body') : jobs.some((job) => items[job.id]!.state === 'unknown' && !items[job.id]!.final) ? t('send.done.unsure.body') : ''}</p>
      ) : (
        <>
          <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink/80 [overflow-wrap:anywhere]">{t('send.intro', { email: profile.email ?? '' })}</p>
          {fitted && <p className="mt-2 max-w-xl text-ink/80">{t('send.intro.main')}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
            <a href="/api/my-cv" target="_blank" rel="noreferrer" className={secondaryButton}><FileText size={16} aria-hidden="true" /> {t('send.cv')}</a>
            {left > 0 && <p className="text-sm text-ink/75">{t('send.left', { count: left })}</p>}
          </div>
        </>
      )}

      <ul className="mt-8 border-b border-rule">
        {jobs.map((job) => {
          const item = items[job.id]!;
          const expanded = open === job.id && !busy && item.state !== 'sent';
          const locked = item.state === 'unknown';
          return (
            <li key={job.id} className="border-t border-rule py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h3 className="break-words font-display text-lg font-semibold leading-snug text-ink">{job.title}</h3>
                  <p className="mt-0.5 break-words text-sm text-ink/75">{job.employerName}{job.closesAt ? ` · ${t('jobs.card.closes', { date: formatDate(job.closesAt) })}` : ''}</p>
                  <p className="mt-0.5 text-sm text-ink/75 [overflow-wrap:anywhere]">{t('send.to', { email: job.applyEmail ?? '' })}</p>
                </div>
                <StateMark state={item.state} />
              </div>
              {item.error && <p role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{item.error}</p>}
              {item.state !== 'sent' && !busy && (
                <div className="mt-2 flex flex-wrap items-center gap-x-5">
                  <button type="button" aria-expanded={expanded} aria-controls={`send-${job.id}`} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#8A4316] underline-offset-4 hover:underline" onClick={() => setOpen(expanded ? null : job.id)}>
                      <ChevronDown size={16} aria-hidden="true" className={expanded ? 'rotate-180' : ''} /> {t('send.letter')}<span className="sr-only">: {job.title}</span>
                  </button>
                  <Link to={`/jobs/${job.id}`} target="_blank" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#8A4316] underline-offset-4 hover:underline">{t('applyMany.readJob')}<ExternalLink size={14} aria-hidden="true" /><span className="sr-only">: {job.title}</span></Link>
                  {finished && !item.final && (item.state === 'notSent' || item.state === 'unknown') && <button type="button" className="min-h-11 text-sm font-semibold text-[#8A4316] underline underline-offset-4" onClick={() => void sendAll([job])}>{t('send.retry')}<span className="sr-only">: {job.title}</span></button>}
                  {!finished && jobs.length > 1 && <button type="button" className="min-h-11 text-sm text-ink/75 underline underline-offset-4 hover:text-ink" onClick={() => { setJobs((now) => now.filter((other) => other.id !== job.id)); heading.current?.focus(); }}>{t('send.remove')}<span className="sr-only">: {job.title}</span></button>}
                </div>
              )}
              {expanded && locked && (
                <div id={`send-${job.id}`} className="mt-3 max-w-2xl">
                  <p className="text-sm text-ink/80">{t('send.repeats')}</p>
                  <p className="mt-3 break-words font-medium text-ink">{item.subject}</p>
                  <p className="mt-2 whitespace-pre-line break-words leading-relaxed text-ink/85">{item.letter}</p>
                </div>
              )}
              {expanded && !locked && (
                <div id={`send-${job.id}`} className="mt-3">
                  <label htmlFor={`subject-${job.id}`} className="block text-sm font-medium text-ink">{t('send.subject')}</label>
                  <input id={`subject-${job.id}`} maxLength={200} className={`${fieldClass} mt-1`} value={item.subject} onChange={(event) => edit(job.id, { subject: event.target.value })} />
                  <label htmlFor={`letter-${job.id}`} className="mt-4 block text-sm font-medium text-ink">{t('applyMany.letter')}</label>
                  <textarea id={`letter-${job.id}`} rows={14} maxLength={4000} className={`${fieldClass} mt-1 leading-relaxed`} value={item.letter} onChange={(event) => edit(job.id, { letter: event.target.value })} />
                  <PolishLetter jobId={job.id} letter={item.letter} onChange={(text) => edit(job.id, { letter: text })} />
                  <CheckLetter jobId={job.id} letter={item.letter} />
                </div>
              )}
            </li>
          );
        })}
      </ul>


      {blocked && !busy && !finished && <button type="button" className={`${secondaryButton} mt-6`} onClick={() => { refresh(); onOneByOne(); }}>{t('send.oneByOne')}</button>}
      {!busy && !blocked && toSend.length > 0 && (!finished || !read) && (
        <div className="mt-6">
          <label className="flex cursor-pointer items-start gap-3 text-ink">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F]" checked={read} aria-describedby={asked && !read ? 'send-read-needed' : undefined} onChange={(event) => setRead(event.target.checked)} />
            <span>{t(fitted ? (toSend.length === 1 ? 'send.read.main.one' : 'send.read.main') : toSend.length === 1 ? 'send.read.one' : 'send.read')}</span>
          </label>
          {asked && !read && <p id="send-read-needed" role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{t(fitted ? 'send.read.main.needed' : 'send.read.needed')}</p>}
          {!finished && <><button type="button" className={`${primaryButton} mt-5 w-full !py-4 !text-base sm:w-auto sm:!px-8`} onClick={() => void sendAll(toSend)}>
            <Send size={18} aria-hidden="true" /> {toSend.length === 1 ? t('send.action.one') : t('send.action', { count: toSend.length })}
          </button>
          {overLimit ? <p className="mt-5 max-w-xl text-sm text-ink/75">{t('send.overLimit')}</p> : others > 0 && <p className="mt-5 max-w-xl text-sm text-ink/75">{others === 1 ? t('send.others.one') : t('send.others', { count: others })}</p>}
          <button type="button" className="mt-4 block min-h-11 text-sm text-ink/75 underline underline-offset-4 hover:text-ink" onClick={() => { refresh(); onOneByOne(); }}>{t('send.oneByOne')}</button></>}
        </div>
      )}
      {finished && !busy && (
        <button type="button" className={`${primaryButton} mt-8`} onClick={() => { refresh(); onDone(); }}>
          {others === 0 ? t('applyMany.done.action') : others === 1 ? t('send.more.one') : t('send.more', { count: others })}
        </button>
      )}
    </section>
  );
}
