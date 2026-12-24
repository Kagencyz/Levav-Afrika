// Levav 28 practice week (PDR-0039). Shows only what the server returns: the
// situation, the choices, and feedback on the choice made. No score, and no
// client code judges a decision (PDR-0001).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { PageShell, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Week = NonNullable<inferRouterOutputs<AppRouter>['levav28']['current']['week']>;
type Day = Week['days'][number];
type Inputs = inferRouterInputs<AppRouter>['levav28'];
type Seniority = Inputs['setUp']['seniority'];
type Level = Inputs['startReadyMade']['level'];

const SENIORITIES: { value: Seniority; label: CopyKey }[] = [
  { value: 'starting', label: 'practice.seniority.starting' },
  { value: 'doing', label: 'practice.seniority.doing' },
  { value: 'supervising', label: 'practice.seniority.supervising' },
  { value: 'heading', label: 'practice.seniority.heading' },
];
const LEVELS: { value: Level; label: CopyKey }[] = [
  { value: 'staff_accountant', label: 'practice.ready.staff_accountant' },
  { value: 'senior_accountant', label: 'practice.ready.senior_accountant' },
  { value: 'accounting_manager', label: 'practice.ready.accounting_manager' },
  { value: 'stores_supervisor', label: 'practice.ready.stores_supervisor' },
  { value: 'stores_manager', label: 'practice.ready.stores_manager' },
];
const WORK_MIN = 20;

/** Only approved copy reaches the person, never a server's raw message. */
function errorText(error: { message: string }, stage: 'setUp' | 'day'): string {
  switch (error.message) {
    case 'LEVAV28_ROLE_UNCLEAR': return t('practice.error.unclear');
    case 'LEVAV28_LIMIT': return stage === 'day' ? t('practice.error.limit.day') : t('practice.error.limit');
    case 'LEVAV28_WEEK_LIMIT': return t('practice.error.weekLimit');
    case 'LEVAV28_NOT_WRITTEN':
    case 'AI_UNAVAILABLE': return stage === 'day' ? t('practice.error.notWritten.day') : t('practice.error.notWritten');
    default: return t('global.error.generic.title');
  }
}

function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="mt-2 text-sm text-red-800">{children}</p>;
}

function Failure({ error, stage, onRetry }: { error: { message: string } | null; stage: 'setUp' | 'day'; onRetry: () => void }) {
  if (!error) return null;
  if (isAgeRequired(error)) return <AgeConfirmation onConfirmed={onRetry} />;
  return <Problem>{errorText(error, stage)}</Problem>;
}

/** A visible, spoken wait. AI writing can take most of a minute, so it says so. */
function Waiting({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <p role="status" className="mt-4 text-sm text-ink/75">
      {show && <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{children}</span>}
    </p>
  );
}

function Radios<T extends string>({ name, legend, options, value, onChange, error }: {
  name: string; legend: ReactNode; options: { value: T; label: ReactNode }[]; value: T | null; onChange: (value: T) => void; error?: string | null;
}) {
  return (
    <fieldset aria-describedby={error ? `${name}-error` : undefined}>
      <legend className="text-base font-medium text-ink">{legend}</legend>
      <div className="mt-3 space-y-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-base leading-relaxed text-ink transition-colors focus-within:ring-2 focus-within:ring-[#A8541F] ${value === option.value ? 'border-[#A8541F] bg-[#A8541F]/[0.06]' : 'border-rule hover:bg-ink/[0.03]'}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F] focus-visible:outline-none"
            />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
      {error && <Problem id={`${name}-error`}>{error}</Problem>}
    </fieldset>
  );
}

function SetUp({ aiAvailable, onWeek, onBack }: { aiAvailable: boolean; onWeek: (week: Week) => void; onBack: (() => void) | null }) {
  const [work, setWork] = useState('');
  const [goal, setGoal] = useState('');
  const [seniority, setSeniority] = useState<Seniority | null>(null);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const [level, setLevel] = useState<Level | null>(null);
  const [triedLevel, setTriedLevel] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const setUp = trpc.levav28.setUp.useMutation({ onSuccess: onWeek });
  const ready = trpc.levav28.startReadyMade.useMutation({ onSuccess: onWeek });
  const busy = setUp.isPending || ready.isPending;

  const workError = tried && work.trim().length < WORK_MIN;
  const seniorityError = tried && !seniority;
  const consentError = tried && !consent;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    const firstWrong = work.trim().length < WORK_MIN ? '#practice-work' : !seniority ? 'input[name=seniority]' : !consent ? '#practice-consent' : null;
    // A failed submit takes focus to the first field to fix, so its error is read out.
    if (firstWrong) return form.current?.querySelector<HTMLElement>(firstWrong)?.focus();
    setUp.mutate({ work: work.trim(), goal: goal.trim(), seniority: seniority!, consent: true });
  }

  function submitReady(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTriedLevel(true);
    if (level) ready.mutate({ level });
  }

  return (
    <>
      {onBack && <button type="button" className={`${secondaryButton} mt-6`} disabled={busy} onClick={onBack}>{t('practice.back')}</button>}
      {aiAvailable && (
        <form ref={form} onSubmit={submit} noValidate className="mt-8 max-w-xl space-y-6 border-t border-ink pt-6">
          <h2 className="font-display text-2xl text-ink">{t('practice.form.title')}</h2>
          <div>
            <label htmlFor="practice-work" className="text-base font-medium text-ink">{t('practice.form.work')}</label>
            <p id="practice-work-help" className="mt-1 text-sm text-ink/70">{t('practice.form.work.help')}</p>
            <textarea
              id="practice-work" rows={4} maxLength={600} value={work} onChange={(e) => setWork(e.target.value)}
              aria-invalid={workError || undefined}
              aria-describedby={workError ? 'practice-work-help practice-work-error' : 'practice-work-help'}
              className={`${fieldClass} mt-2`}
            />
            {workError && <Problem id="practice-work-error">{t('practice.error.work')}</Problem>}
          </div>
          <div>
            <label htmlFor="practice-goal" className="text-base font-medium text-ink">{t('practice.form.goal')}</label>
            <p id="practice-goal-help" className="mt-1 text-sm text-ink/70">{t('practice.form.goal.help')}</p>
            <textarea id="practice-goal" rows={2} maxLength={400} value={goal} onChange={(e) => setGoal(e.target.value)} aria-describedby="practice-goal-help" className={`${fieldClass} mt-2`} />
          </div>
          <Radios
            name="seniority" legend={t('practice.form.seniority')} value={seniority} onChange={setSeniority}
            options={SENIORITIES.map((s) => ({ value: s.value, label: t(s.label) }))}
            error={seniorityError ? t('practice.error.seniority') : null}
          />
          <div>
            <p id="practice-privacy" className="text-sm leading-relaxed text-ink/75">{t('practice.privacy')}</p>
            <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-base text-ink">
              <input
                id="practice-consent" type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
                aria-invalid={consentError || undefined}
                aria-describedby={consentError ? 'practice-privacy practice-consent-error' : 'practice-privacy'}
                className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]"
              />
              <span>{t('practice.consent')}</span>
            </label>
            {consentError && <Problem id="practice-consent-error">{t('practice.error.consent')}</Problem>}
          </div>
          <div>
            <button type="submit" className={`${primaryButton} w-full sm:w-auto`} aria-disabled={busy}>{t('practice.form.submit')}</button>
            <Waiting show={setUp.isPending}>{t('practice.creating')}</Waiting>
            <Failure error={setUp.error} stage="setUp" onRetry={() => setUp.reset()} />
          </div>
        </form>
      )}

      <form onSubmit={submitReady} noValidate className="mt-10 max-w-xl border-t border-ink pt-6">
        <h2 className="font-display text-2xl text-ink">{t('practice.ready.title')}</h2>
        <p className="mb-5 mt-2 text-base text-ink/75">{t('practice.ready.body')}</p>
        <Radios
          name="level" legend={t('practice.ready.legend')} value={level} onChange={setLevel}
          options={LEVELS.map((l) => ({ value: l.value, label: t(l.label) }))}
          error={triedLevel && !level ? t('practice.error.seniority') : null}
        />
        <button type="submit" className={`${secondaryButton} mt-5 w-full sm:w-auto`} aria-disabled={busy}>{t('practice.ready.start')}</button>
        <Failure error={ready.error} stage="setUp" onRetry={() => ready.reset()} />
      </form>
    </>
  );
}

function Workplace({ week }: { week: Week }) {
  return (
    <>
      <p className="mt-3 text-lg leading-relaxed text-ink/85">{week.context}</p>
      <p className="mt-4 text-base font-medium text-ink">{t('practice.check.role', { role: week.roleTitle })}</p>
      <h3 className="mt-5 text-base font-medium text-ink">{t('practice.check.people')}</h3>
      <ul className="mt-2 divide-y divide-rule border-y border-rule">
        {week.people.map((p) => (
          <li key={p.name} className="flex flex-wrap justify-between gap-x-4 py-2.5 text-base">
            <span className="font-medium text-ink">{p.name}</span>
            <span className="text-ink/75">{p.role}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

function Decision({ week, day, onWeek }: { week: Week; day: Day; onWeek: (week: Week) => void }) {
  const [choice, setChoice] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const utils = trpc.useUtils();
  const answer = trpc.levav28.answer.useMutation({
    onSuccess: onWeek,
    // Answered in another tab: show what is saved.
    onError: (error) => { if (error.message === 'LEVAV28_ALREADY_ANSWERED') void utils.levav28.current.invalidate(); },
  });
  function submit(event: FormEvent) {
    event.preventDefault();
    if (answer.isPending) return;
    setTried(true);
    if (choice) answer.mutate({ weekId: week.id, day: day.day, optionId: choice });
  }
  return (
    <form onSubmit={submit} noValidate className="mt-8">
      <Radios
        name="decision" legend={t('practice.question')} value={choice} onChange={setChoice}
        options={day.options.map((o) => ({ value: o.id, label: o.text }))}
        error={tried && !choice ? t('practice.choose.error') : null}
      />
      <button type="submit" className={`${primaryButton} mt-5 w-full sm:w-auto`} aria-disabled={answer.isPending}>{t('practice.choose')}</button>
      <Waiting show={answer.isPending}>{t('practice.saving')}</Waiting>
      <Failure error={answer.error} stage="day" onRetry={() => answer.reset()} />
    </form>
  );
}

const chosenText = (day: Day) => day.options.find((o) => o.id === day.answer?.optionId)?.text ?? '';

function DayRecord({ day }: { day: Day }) {
  return (
    <dl className="mt-4 space-y-4 text-base leading-relaxed">
      <div>
        <dt className="label-mono text-ink-muted">{t('practice.chose')}</dt>
        <dd className="mt-1 text-ink">{chosenText(day)}</dd>
      </div>
      <div className="border-l-2 border-[#A8541F] pl-4">
        <dt className="label-mono text-copper-deep">{t('practice.feedback')}</dt>
        <dd className="mt-1 text-ink">{day.answer?.feedback}</dd>
      </div>
    </dl>
  );
}

function Player({ week, onWeek, onRestart }: { week: Week; onWeek: (week: Week) => void; onRestart: () => void }) {
  const open = trpc.levav28.openDay.useMutation({ onSuccess: onWeek });
  const heading = useRef<HTMLHeadingElement>(null);
  const day = week.days.at(-1);
  const answered = Boolean(day?.answer);
  const stage = `${day?.day ?? 0}`;
  const first = useRef(true);

  // Each new day starts at the top and its heading takes focus, so it is read out.
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    window.scrollTo({ top: 0 });
    heading.current?.focus();
  }, [stage, week.finished]);

  const openNext = (label: string) => (
    <>
      <button type="button" className={`${primaryButton} w-full sm:w-auto`} aria-disabled={open.isPending} onClick={() => !open.isPending && open.mutate({ weekId: week.id })}>{label}</button>
      {/* Ready-made days open at once; only written days need the long wait explained. */}
      <Waiting show={open.isPending && week.source === 'generated'}>{t('practice.writing')}</Waiting>
      <Failure error={open.error} stage="day" onRetry={() => open.reset()} />
    </>
  );

  if (!day) {
    return (
      <section aria-labelledby="practice-check" className="mt-8 max-w-xl border-t border-ink pt-6">
        <p className="label-mono text-ink-muted">{t('practice.check.title')}</p>
        <h2 id="practice-check" ref={heading} tabIndex={-1} className="mt-2 font-display text-2xl text-ink focus:outline-none">{week.title}</h2>
        <Workplace week={week} />
        <div className="mt-6">
          {openNext(t('practice.check.start'))}
          <button type="button" className={`${secondaryButton} mt-2 w-full sm:w-auto`} disabled={open.isPending} onClick={onRestart}>{t('practice.check.change')}</button>
        </div>
      </section>
    );
  }

  if (week.finished) {
    return (
      <section aria-labelledby="practice-finished" className="mt-8 max-w-xl border-t border-ink pt-6">
        <h2 id="practice-finished" ref={heading} tabIndex={-1} className="font-display text-2xl text-ink focus:outline-none">{t('practice.finished.title')}</h2>
        <p className="mt-2 text-lg text-ink/85">{t('practice.finished.body')}</p>
        <ol className="mt-6 divide-y divide-rule border-y border-rule">
          {week.days.map((d) => (
            <li key={d.day} className="py-5">
              <h3 className="text-base font-semibold text-ink">{t('practice.day', { day: d.day, total: week.totalDays })}</h3>
              <p className="mt-2 text-base leading-relaxed text-ink/75">{d.stimulus}</p>
              <DayRecord day={d} />
            </li>
          ))}
        </ol>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link to="/opportunities" className={primaryButton}>{t('practice.finished.jobs')}</Link>
          <Link to="/quickwork" className={secondaryButton}>{t('practice.finished.quickwork')}</Link>
          <button type="button" className={secondaryButton} onClick={onRestart}>{t('practice.finished.again')}</button>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="practice-day" className="mt-8 max-w-xl border-t border-ink pt-6">
      <h2 id="practice-day" ref={heading} tabIndex={-1} className="font-display text-2xl text-ink focus:outline-none">{t('practice.day', { day: day.day, total: week.totalDays })}</h2>
      <p className="mt-4 text-base font-semibold text-ink">{t('practice.from', { name: day.from.name, role: day.from.role })}</p>
      <p className="mt-2 text-lg leading-relaxed text-ink">{day.stimulus}</p>
      <div aria-live="polite">{answered && <DayRecord day={day} />}</div>
      {answered
        ? <div className="mt-6">{openNext(t('practice.next', { day: day.day + 1 }))}</div>
        : <Decision key={day.day} week={week} day={day} onWeek={onWeek} />}
      <details className="mt-8 border-t border-rule pt-2">
        <summary className="inline-flex min-h-11 cursor-pointer items-center rounded-md font-medium text-[#8A4316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]">{t('practice.workplace')}</summary>
        <p className="mt-2 text-base font-medium text-ink">{week.title}</p>
        <Workplace week={week} />
        {/* A way out of a week that does not fit, or that cannot be written further. */}
        <button type="button" className={`${secondaryButton} mt-5`} onClick={onRestart}>{t('practice.finished.again')}</button>
      </details>
    </section>
  );
}

export default function PracticeWeek() {
  const utils = trpc.useUtils();
  const current = trpc.levav28.current.useQuery(undefined, { retry: 1, refetchOnWindowFocus: false });
  const [restarting, setRestarting] = useState(false);
  const onWeek = (week: Week) => {
    utils.levav28.current.setData(undefined, (old) => ({ aiAvailable: old?.aiAvailable ?? false, week }));
    setRestarting(false);
  };

  // Once a day is open, the situation comes first on a small screen, not the introduction.
  const underWay = !restarting && Boolean(current.data?.week?.days.length);

  let body: ReactNode;
  if (current.isPending) {
    body = <Waiting show>{t('practice.loading')}</Waiting>;
  } else if (current.isError) {
    body = (
      <div className="mt-8">
        <Problem>{t('global.error.generic.title')}</Problem>
        <button type="button" className={`${secondaryButton} mt-4`} onClick={() => void current.refetch()}>{t('global.action.retry')}</button>
      </div>
    );
  } else if (current.data.week && !restarting) {
    body = <Player key={current.data.week.id} week={current.data.week} onWeek={onWeek} onRestart={() => setRestarting(true)} />;
  } else {
    body = <SetUp aiAvailable={current.data.aiAvailable} onWeek={onWeek} onBack={current.data.week ? () => setRestarting(false) : null} />;
  }

  return (
    <PageShell narrow>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('practice.title')}</h1>
      {!underWay && <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink/85">{t('practice.intro')}</p>}
      <p className="mt-4 max-w-xl text-sm font-medium text-ink">{t('practice.label')}</p>
      {!underWay && <p className="mt-1 max-w-xl text-sm text-ink/75">{t('practice.optional')}</p>}
      {body}
    </PageShell>
  );
}
