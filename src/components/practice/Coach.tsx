// The Levav 28 coach (PDR-0069): a short talk about one decision. It shows only what the server returns.
// Nothing here judges an answer, and nothing it shows is a score (PDR-0001).
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AiLink } from '@/components/AiLink';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { Problem, Waiting } from '@/components/practice/practiceUi';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Current = inferRouterOutputs<AppRouter>['levav28']['current'];
export type CoachAccess = Current['coach'];
type Week = NonNullable<Current['week']>;
type Day = Week['days'][number];
type Turn = Day['coach']['turns'][number];

const TEXT_MAX = 800;
const ERRORS: Record<string, CopyKey> = {
  LEVAV28_COACH_LIMIT: 'coach.error.limit',
  LEVAV28_COACH_FAILED: 'coach.error.failed',
  LEVAV28_COACH_UNRELATED: 'coach.error.unrelated',
  LEVAV28_COACH_CONSENT: 'coach.error.consent',
  LEVAV28_COACH_MOVED_ON: 'coach.error.movedOn',
  AI_UNAVAILABLE: 'coach.error.failed',
};

/** The coach speaks at the left edge; the person's own words sit inside a quiet panel. */
function Line({ who, mine, children }: { who: string; mine?: boolean; children: ReactNode }) {
  return (
    <div className={mine ? 'ml-6 rounded-xl bg-ink/[0.05] px-4 py-3 sm:ml-12' : 'border-l-2 border-[#0E5A47] pl-4'}>
      <p className="text-sm font-semibold text-ink/75">{who}</p>
      <div className="mt-1 space-y-2 whitespace-pre-line break-words text-base leading-relaxed text-ink">{children}</div>
    </div>
  );
}

function Reply({ reply, name }: { reply: Turn['reply']; name: string }) {
  if (reply.kind === 'care') return <Line who={t('coach.name')}><p>{t('coach.care')}</p></Line>;
  if (reply.kind === 'question') return <Line who={t('coach.name')}><p>{reply.reply}</p><p className="font-medium">{reply.question}</p></Line>;
  if (reply.kind === 'scene') {
    return (
      <div className="space-y-5">
        <Line who={t('coach.answers', { name })}><p>{reply.says}</p></Line>
        <Line who={t('coach.name')}><p className="font-medium">{reply.question}</p></Line>
      </div>
    );
  }
  const parts: [CopyKey, string][] = [['coach.close.strong', reply.strong], ['coach.close.sharpen', reply.sharpen], ['coach.close.words', `“${reply.words}”`], ['coach.close.next', reply.next]];
  return (
    <Line who={t('coach.name')}>
      <dl className="space-y-3">
        {parts.map(([label, text]) => <div key={label}><dt className="font-semibold">{t(label)}</dt><dd>{text}</dd></div>)}
      </dl>
    </Line>
  );
}

function Talk({ turns, name, latest }: { turns: Turn[]; name: string; latest?: RefObject<HTMLDivElement | null> }) {
  return turns.map((turn, i) => (
    <div key={turn.step} className="space-y-5">
      {turn.said && <Line who={t('coach.you')} mine><p>{turn.said}</p></Line>}
      <div ref={i === turns.length - 1 ? latest : undefined} tabIndex={-1} className="scroll-mt-24 focus:outline-none"><Reply reply={turn.reply} name={name} /></div>
    </div>
  ));
}

export function Coach({ week, day, access, folded, onWeek, onTalking }: { week: Week; day: Day; access: CoachAccess; /** In the record of a finished week, where a saved talk starts closed. */ folded?: boolean; onWeek: (week: Week) => void; /** Told when an answer is being asked for, so the page can quieten its own main button. */ onTalking?: (talking: boolean) => void }) {
  const { turns, finished } = day.coach;
  const [open, setOpen] = useState(turns.length > 0 && !folded);
  const [text, setText] = useState('');
  const [agree, setAgree] = useState(false);
  const [wrong, setWrong] = useState<'short' | 'consent' | null>(null);
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const latest = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();
  const say = trpc.levav28.coachSay.useMutation({
    onSuccess: (next) => { setText(''); onWeek(next); },
    onError: (error) => { if (error.message === 'LEVAV28_COACH_MOVED_ON') void utils.levav28.current.invalidate(); },
  });

  // The newest reply takes focus, so it is read out and a small screen shows it from its start.
  const seen = useRef(turns.length);
  useEffect(() => {
    if (turns.length > seen.current) latest.current?.focus();
    seen.current = turns.length;
  }, [turns.length]);

  const canSpeak = access.available && !finished;
  const talking = open && canSpeak;
  useEffect(() => onTalking?.(talking), [talking, onTalking]);

  if (!turns.length && !access.available) return null;
  const needsConsent = !access.agreed;

  function start() {
    setOpen(true);
    requestAnimationFrame(() => (needsConsent ? box.current : field.current)?.focus());
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (say.isPending) return;
    const problem = needsConsent && !agree ? 'consent' : text.trim().length < 3 ? 'short' : null;
    setWrong(problem);
    if (problem) return (problem === 'consent' ? box : field).current?.focus();
    say.mutate({ weekId: week.id, day: day.day, step: turns.length + 1, text: text.trim(), ...(needsConsent ? { terms: 1 as const } : {}) });
  }

  if (!open) {
    return (
      <div className="mt-6">
        {!turns.length && !folded && <p className="text-base leading-relaxed text-ink/85">{t('coach.invite', { name: day.from.name })}</p>}
        <button type="button" className={`${secondaryButton} mt-3 w-full sm:w-auto`} onClick={() => (turns.length ? setOpen(true) : start())}>{t(turns.length ? 'coach.show' : 'coach.start')}</button>
      </div>
    );
  }

  return (
    <section aria-labelledby={`${id}-title`} className="mt-8 border-t border-rule pt-6">
      <h3 id={`${id}-title`} className="font-display text-xl text-ink">{t('coach.title')}</h3>
      <p className="mt-1 text-sm text-ink/75">{t('coach.label')}</p>
      <div className="mt-5 space-y-5">
        <Line who={t('coach.name')}><p className="font-medium">{t('coach.opening')}</p></Line>
        <Talk turns={turns} name={day.from.name} latest={latest} />
      </div>
      {canSpeak && (
        <form onSubmit={submit} noValidate className="mt-6 space-y-5">
          {needsConsent && (
            <div>
              <p id={`${id}-privacy`} className="text-sm leading-relaxed text-ink/75">{t('coach.privacy')} <AiLink /></p>
              <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-base text-ink">
                <input
                  ref={box} type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setWrong(null); }}
                  aria-invalid={wrong === 'consent' || undefined} aria-describedby={wrong === 'consent' ? `${id}-privacy ${id}-consent` : `${id}-privacy`}
                  className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]"
                />
                <span>{t('coach.consent')}</span>
              </label>
              {wrong === 'consent' && <Problem id={`${id}-consent`}>{t('coach.error.consent')}</Problem>}
            </div>
          )}
          <div>
            <label htmlFor={`${id}-say`} className="text-base font-medium text-ink">{t('coach.field')}</label>
            <p id={`${id}-help`} className="mt-1 text-sm text-ink/70">{t('coach.field.help')}</p>
            <textarea
              ref={field} id={`${id}-say`} rows={3} maxLength={TEXT_MAX} value={text} readOnly={say.isPending} onChange={(e) => { setText(e.target.value); setWrong(null); }}
              aria-invalid={wrong === 'short' || undefined} aria-describedby={wrong === 'short' ? `${id}-help ${id}-short` : `${id}-help`} className={`${fieldClass} mt-2`}
            />
            {wrong === 'short' && <Problem id={`${id}-short`}>{t('coach.error.short')}</Problem>}
          </div>
          <div>
            <button type="submit" className={`${primaryButton} w-full sm:w-auto`} aria-disabled={say.isPending}>{t('coach.send')}</button>
            <Waiting show={say.isPending}>{t('coach.thinking')}</Waiting>
            {say.error && (isAgeRequired(say.error) ? <AgeConfirmation onConfirmed={() => say.reset()} /> : <Problem>{t(ERRORS[say.error.message] ?? 'global.error.generic.title')}</Problem>)}
          </div>
        </form>
      )}
    </section>
  );
}

/** What Levav still keeps from weeks that are no longer on the page. */
export function EarlierTalks({ exceptWeekId }: { exceptWeekId?: string }) {
  const [open, setOpen] = useState(false);
  const talks = trpc.levav28.earlierTalks.useQuery({ exceptWeekId }, { enabled: open, retry: 1 });
  return (
    <details className="mt-10 max-w-xl border-t border-rule pt-2" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md font-medium text-[#8A4316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]">{t('coach.earlier')}</summary>
      <Waiting show={open && talks.isPending}>{t('practice.loading')}</Waiting>
      {talks.isError && <Problem>{t('global.error.generic.title')}</Problem>}
      <ol className="divide-y divide-rule">
        {talks.data?.map((talk) => (
          <li key={talk.id} className="py-5">
            <h3 className="text-base font-semibold text-ink">{t('coach.earlier.day', { week: talk.week, day: talk.day })}</h3>
            <p className="mt-2 text-base leading-relaxed text-ink/75">{talk.stimulus}</p>
            <p className="label-mono mt-4 text-ink-muted">{t('practice.chose')}</p>
            <p className="mt-1 text-base text-ink">{talk.chosen}</p>
            <div className="mt-5 space-y-5"><Talk turns={talk.turns} name={talk.name} /></div>
          </li>
        ))}
      </ol>
    </details>
  );
}
