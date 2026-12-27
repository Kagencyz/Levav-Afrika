// Apply to several matches in one sitting. Levav lines up the jobs and writes a first letter for each
// from the member's own profile; the member reads it, sends it and says so. Levav never sends on its own.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ArrowLeft, ArrowRight, Check, Copy, ExternalLink, FileText, Loader2, Mail } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { useAuth } from '@/hooks/useAuth';
import { t } from '@/copy';
import { LETTER_MAX, draftCoverLetter } from '@/lib/coverLetter';
import { APPLY_PRESELECTED, APPLY_SESSION_LIMIT, emailLink, idsFromParam, letterProfileFrom, openToMember, stillInQueue, stillToApply } from '@/lib/applyQueue';
import { PageShell, StateMessage, errorMessage, fieldClass, formatDate, locationLabel, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { reasonText, type MatchItem } from '@/components/jobs/matchUi';
import { SendTogether } from '@/components/jobs/SendTogether';
import { PolishLetter } from '@/components/jobs/PolishLetter';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

function Loading() {
  return (
    <div className="flex justify-center py-20" role="status">
      <Loader2 className="h-8 w-8 animate-spin text-[#8A4316]" aria-hidden="true" />
      <span className="sr-only">{t('global.state.loading')}</span>
    </div>
  );
}

function Choose({ matches, onStart }: { matches: MatchItem[]; onStart: (ids: string[]) => void }) {
  const [chosen, setChosen] = useState<string[]>(() => matches.slice(0, APPLY_PRESELECTED).map((match) => match.job.id));
  const full = chosen.length >= APPLY_SESSION_LIMIT;
  const toggle = (id: string) => setChosen((now) => (now.includes(id) ? now.filter((other) => other !== id) : [...now, id]));
  return (
    <>
      <fieldset className="mt-8">
        <legend className="text-sm text-ink/75">{t('applyMany.choose', { max: APPLY_SESSION_LIMIT })}</legend>
        <ul className="mt-3 border-b border-rule">
          {matches.map(({ job, reasons }) => {
            const on = chosen.includes(job.id);
            return (
              <li key={job.id} className="border-t border-rule">
                <label className={`flex cursor-pointer gap-4 py-4 ${!on && full ? 'opacity-70' : ''}`}>
                  <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F]" checked={on} disabled={!on && full} onChange={() => toggle(job.id)} />
                  <span className="min-w-0 [overflow-wrap:anywhere]">
                    <span className="block font-medium text-ink">{job.title}</span>
                    <span className="block text-sm text-ink/75">{job.employerName} · {locationLabel(job)}{job.closesAt ? ` · ${t('jobs.card.closes', { date: formatDate(job.closesAt) })}` : ''}</span>
                    {reasons[0] && <span className="mt-1 block text-sm text-[#0E5A47]">{reasonText(reasons[0])}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="button" className={primaryButton} disabled={chosen.length === 0} onClick={() => onStart(matches.map((m) => m.job.id).filter((id) => chosen.includes(id)))}>
          {t('applyMany.start', { count: chosen.length })} <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>
    </>
  );
}

function ApplyStep({ jobId, reasons, unsure, asksForMore, left, onApplied, onSkip }: { jobId: string; reasons: MatchItem['reasons']; unsure: boolean; asksForMore: boolean; left: number; onApplied: () => void; onSkip: () => void }) {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const job = trpc.jobs.getById.useQuery({ id: jobId }, { retry: false });
  const own = trpc.talent.getOwnProfile.useQuery(undefined, { retry: false });
  const [edited, setEdited] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const click = trpc.jobs.recordApplyClick.useMutation();
  const done = () => { void utils.jobs.trackerList.invalidate(); void utils.dashboard.summary.invalidate(); onApplied(); };
  const mark = trpc.jobs.trackerSave.useMutation({ onSuccess: done });
  const send = trpc.jobs.submitApplication.useMutation({ onSuccess: done });
  const draft = useMemo(
    () => (job.data && own.data ? draftCoverLetter(letterProfileFrom(own.data, user?.email), { role: job.data.title, employer: job.data.employerName, skills: job.data.skills }) : ''),
    [job.data, own.data, user?.email],
  );
  // Each new job starts at its own heading, for the eye and for a screen reader.
  useEffect(() => { if (job.data) { window.scrollTo({ top: 0 }); heading.current?.focus({ preventScroll: true }); } }, [job.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (job.isPending || own.isPending) return <Loading />;
  const data = job.data;
  if (!data || !data.isOpen) {
    return <StateMessage title={t(data || job.error?.data?.code === 'NOT_FOUND' ? 'jobs.detail.closed.title' : 'global.error.generic.title')} action={<button type="button" className={primaryButton} onClick={onSkip}>{t('applyMany.next')}</button>} />;
  }
  const letter = edited ?? draft;
  const inLevav = data.applyMethod === 'levav';
  const canApply = inLevav ? data.viewerVetted : Boolean(data.applyUrl || data.applyEmail);
  const error = send.error ?? mark.error;
  const copy = () => navigator.clipboard.writeText(letter).then(() => { setCopied(true); setCopyFailed(false); }, () => { setCopied(false); setCopyFailed(true); });

  return (
    <article aria-labelledby="ap-title" className="mt-8">
      <p className="label-mono text-ink-muted">{left === 1 ? t('applyMany.left.one') : t('applyMany.left', { count: left })}</p>
      <h2 id="ap-title" ref={heading} tabIndex={-1} className="mt-3 font-display text-2xl leading-tight text-ink focus:outline-none sm:text-3xl">{data.title}</h2>
      <p className="mt-1 text-ink/75">{data.employerName} · {locationLabel(data)}{data.closesAt ? ` · ${t('jobs.card.closes', { date: formatDate(data.closesAt) })}` : ''}</p>
      {reasons.length > 0 && (
        <ul className="mt-4 space-y-1">
          {reasons.slice(0, 3).map((reason) => (
            <li key={reason.kind} className="flex gap-2 text-sm text-ink"><Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-malachite" />{reasonText(reason)}</li>
          ))}
        </ul>
      )}
      <Link to={`/jobs/${data.id}`} target="_blank" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[#8A4316] underline-offset-4 hover:underline">{t('applyMany.readJob')} <ExternalLink size={14} aria-hidden="true" /></Link>

      {unsure && <p role="alert" className="mt-3 rounded-xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] px-4 py-3 text-sm font-medium text-ink">{t('send.warn.unknown')}</p>}
      {asksForMore && <p className="mt-3 rounded-xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] px-4 py-3 text-sm text-ink">{t('send.asksForMore')}</p>}

      {!inLevav && !data.viewerAdult ? (
        <>
          <AgeConfirmation onConfirmed={() => void utils.jobs.getById.invalidate({ id: jobId })} />
          <button type="button" className="mt-4 min-h-11 text-sm text-ink/75 underline underline-offset-4 hover:text-ink" onClick={onSkip}>{t('applyMany.skip')}</button>
        </>
      ) : !canApply ? (
        <div className="mt-6 rounded-2xl border border-[#A8541F]/30 bg-[#A8541F]/[0.04] p-5">
          <p className="font-display text-lg text-ink">{t('jobs.detail.apply.vetting.title')}</p>
          <p className="mt-1 text-sm text-ink/75">{t(own.data?.vettingStatus === 'pending' ? 'jobs.detail.apply.vetting.pending' : 'jobs.detail.apply.vetting.body')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {own.data?.vettingStatus !== 'pending' && <Link to="/profile/create" className={primaryButton}>{t('jobs.detail.apply.vetting.action')}</Link>}
            <button type="button" className={secondaryButton} onClick={onSkip}>{t('applyMany.skip')}</button>
          </div>
        </div>
      ) : (
        <>
          <label htmlFor="ap-letter" className="mt-6 block font-medium text-ink">{t('applyMany.letter')}</label>
          <p id="ap-letter-help" className="mt-1 text-sm text-ink/75">{t(own.data?.mainLetter ? 'applyMany.letter.help.main' : 'applyMany.letter.help')}</p>
          <textarea id="ap-letter" aria-describedby="ap-letter-help" rows={12} maxLength={4000} className={`${fieldClass} mt-2 leading-relaxed`} value={letter} onChange={(event) => { setEdited(event.target.value); setCopied(false); }} />
          {letter.trim().length > LETTER_MAX && <p role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{t('send.error.long')}</p>}
          <PolishLetter jobId={data.id} letter={letter} onChange={(text) => { setEdited(text); setCopied(false); }} />
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={secondaryButton} onClick={copy}><Copy size={16} aria-hidden="true" /> {copied ? t('letter.copied') : t('letter.copy')}</button>
            <Link to="/cv" target="_blank" className={secondaryButton}><FileText size={16} aria-hidden="true" /> {t('applyMany.cv')}</Link>
            <span className="sr-only" role="status">{copied ? t('letter.copied') : ''}</span>
          </div>

          {copyFailed && <p role="alert" className="mt-2 text-sm text-[#8A4316]">{t('applyMany.copyFailed')}</p>}
          {inLevav ? (
            <form className="mt-8 border-t border-rule pt-6" onSubmit={(event) => { event.preventDefault(); if (!send.isPending && letter.trim().length <= LETTER_MAX) send.mutate({ jobId: data.id, phone: (phone ?? own.data?.phone ?? '').trim(), coverNote: letter.trim() }); }}>
              <label htmlFor="ap-phone" className="block text-sm font-medium text-ink">{t('jobs.apply.phone')}</label>
              <input id="ap-phone" type="tel" autoComplete="tel" required pattern="\+?[0-9][0-9 ]{7,18}" className={`${fieldClass} mt-1`} value={phone ?? own.data?.phone ?? ''} onChange={(event) => setPhone(event.target.value)} />
              <button type="submit" className={`${primaryButton} mt-4`} aria-disabled={send.isPending}>{send.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('applyMany.sendLevav', { employer: data.employerName })}</button>
            </form>
          ) : (
            <div className="mt-8 border-t border-rule pt-6">
              <p className="text-sm text-ink/80">{t(data.applyUrl ? (data.applyOnBoard ? 'applyMany.how.advert' : 'applyMany.how.url') : 'applyMany.how.email')}</p>
              {data.applyUrl ? (
                <a href={data.applyUrl} target="_blank" rel="noopener noreferrer nofollow" className={`${primaryButton} mt-3`} onClick={() => { void copy(); click.mutate({ id: data.id }); }}>{t(data.applyOnBoard ? 'jobs.detail.apply.advert' : 'applyMany.open.url')} <ExternalLink size={16} aria-hidden="true" /></a>
              ) : (
                <a href={emailLink(data.applyEmail!, data.title, letter)} className={`${primaryButton} mt-3`} onClick={() => click.mutate({ id: data.id })}><Mail size={16} aria-hidden="true" /> {t('applyMany.open.email')}</a>
              )}
              <p className="mt-6 text-sm text-ink/80">{t('applyMany.confirm.help')}</p>
              <button type="button" className={`${secondaryButton} mt-3`} disabled={mark.isPending} onClick={() => mark.mutate({ jobId: data.id, stage: 'applied' })}><Check size={16} aria-hidden="true" /> {t('applyMany.confirm')}</button>
            </div>
          )}
          {isAgeRequired(error) ? <AgeConfirmation onConfirmed={() => { send.reset(); mark.reset(); }} /> : error && <p role="alert" className="mt-3 text-sm font-medium text-[#8A4316]">{errorMessage(error)}</p>}
          <button type="button" className="mt-4 min-h-11 text-sm text-ink/75 underline underline-offset-4 hover:text-ink" onClick={onSkip}>{t('applyMany.skip')}</button>
        </>
      )}
    </article>
  );
}

export default function ApplyToMatches() {
  const [params, setParams] = useSearchParams();
  const matches = trpc.jobs.myMatches.useQuery(undefined, { retry: 1 });
  const tracker = trpc.jobs.trackerList.useQuery();
  const started = params.has('jobs');
  const own = trpc.talent.getOwnProfile.useQuery(undefined, { retry: false });
  const queue = stillInQueue(idsFromParam(params.get('jobs')), tracker.data ?? []);
  const current = queue[0];
  const navigate = useNavigate();
  const { user } = useAuth();
  const go = (ids: string[], own = params.has('own')) => setParams({ jobs: ids.join(','), ...(own ? { own: '1' } : {}) }, { replace: true });

  // One-tap sending (PDR-0052): the email jobs go together first, then the rest one by one.
  const sending = trpc.applications.status.useQuery(undefined, { retry: false, staleTime: 0 });
  const mayUse = Boolean(sending.data?.available && sending.data.checked);
  const canSend = mayUse && !params.has('own');
  const reviewIds = idsFromParam(params.get('jobs'));
  const review = trpc.applications.review.useQuery({ jobIds: reviewIds }, { enabled: mayUse && reviewIds.length > 0, retry: 1, staleTime: Infinity });
  const byEmail = (review.data ?? []).filter((job) => job.oneTap === 'yes' && job.status !== 'sent' && queue.includes(job.id));
  // Repeating an uncertain one does not use up the day's allowance.
  const fresh = byEmail.filter((job) => !job.repeats).slice(0, sending.data?.left ?? 0);
  const together = byEmail.filter((job) => job.repeats || fresh.includes(job));
  // Fixed once sending opens: a phone that reconnects refreshes everything, and must not lose what was just sent.
  const [session, setSession] = useState<{ jobs: typeof together; queue: string[]; left: number; overLimit: boolean } | null>(null);
  if (!session && canSend && own.data && user && !tracker.isPending && !tracker.isFetching && !sending.isFetching && !review.isFetching && together.length > 0) {
    setSession({ jobs: together, queue, left: sending.data!.left, overLimit: byEmail.length > together.length });
  }
  const found = matches.data?.state === 'ok' ? matches.data.matches : [];
  const vetted = own.data?.vettingStatus === 'vetted';
  const waiting = stillToApply(found, tracker.data ?? []);
  const todo = openToMember(waiting, vetted);

  return (
    <PageShell narrow>
      <Link to="/matches" className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm text-ink/75 hover:text-ink"><ArrowLeft size={16} aria-hidden="true" /> {t('matches.title')}</Link>
      <h1 className={current ? 'text-base font-medium text-ink' : 'font-display text-3xl text-ink sm:text-4xl'}>{t('applyMany.title')}</h1>
      {!started && <p className="mt-2 max-w-xl text-ink/75">{t('applyMany.subtitle')}</p>}

      {(!session && (tracker.isPending || own.isPending || sending.isPending)) || (!session && current && mayUse && (review.isPending || (canSend && (sending.isFetching || tracker.isFetching)))) ? (
        <Loading />
      ) : session && own.data && user ? (
        <SendTogether
          key={session.jobs.map((job) => job.id).join()}
          jobs={session.jobs}
          userId={String(user.id)}
          profile={letterProfileFrom(own.data, user.email)}
          left={session.left}
          overLimit={session.overLimit}
          others={session.queue.length - session.jobs.length}
          onOneByOne={() => { setSession(null); go(session.queue, true); }}
          onDone={() => {
            const rest = session.queue.filter((id) => !session.jobs.some((job) => job.id === id));
            setSession(null);
            if (rest.length > 0) go(rest); else navigate('/dashboard');
          }}
        />
      ) : current ? (
        <ApplyStep
          key={current}
          jobId={current}
          left={queue.length}
          unsure={review.data?.find((job) => job.id === current)?.status === 'unknown'}
          asksForMore={review.data?.find((job) => job.id === current)?.oneTap === 'asks_for_more'}
          reasons={found.find((match) => match.job.id === current)?.reasons ?? []}
          onApplied={() => go(queue.slice(1))}
          onSkip={() => go(queue.slice(1))}
        />
      ) : started ? (
        <div className="mt-8" role="status">
          <StateMessage
            title={t('applyMany.done.title')}
            body={t('applyMany.done.body')}
            action={<Link to="/dashboard" className={primaryButton}>{t('applyMany.done.action')}</Link>}
          />
        </div>
      ) : matches.isPending || tracker.isPending ? (
        <Loading />
      ) : matches.isError || tracker.isError ? (
        <p role="alert" className="mt-8 text-sm text-[#8A4316]">{errorMessage(matches.error ?? tracker.error)}</p>
      ) : todo.length > 0 ? (
        <>
          {sending.data?.available && !sending.data.checked && <p className="mt-4 max-w-xl text-sm text-ink/75">{t('send.unchecked')}</p>}
          {sending.data?.available && sending.data.checked && sending.data.left === 0 && <p className="mt-4 max-w-xl text-sm text-ink/75">{t('send.left.none')}</p>}
          {!own.data?.mainLetter && (
            <p className="mt-6 max-w-xl rounded-2xl border border-rule bg-white p-5 text-ink">
              {t('letter.main.prompt')} <Link to="/cv/cover-letter" className="inline-flex min-h-11 items-center font-semibold text-[#8A4316] underline underline-offset-4">{t('letter.main.prompt.action')}</Link>
            </p>
          )}
          <Choose matches={todo} onStart={go} />
        </>
      ) : (
        <div className="mt-8">
          <StateMessage title={t(waiting.length > 0 ? 'applyMany.held.title' : 'applyMany.none.title')} body={t(waiting.length > 0 ? 'applyMany.held.body' : 'applyMany.none.body')} action={<Link to="/opportunities" className={primaryButton}>{t('matches.empty.action')}</Link>} />
        </div>
      )}
    </PageShell>
  );
}
