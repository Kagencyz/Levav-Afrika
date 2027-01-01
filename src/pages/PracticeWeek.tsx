// Levav 28 practice week (PDR-0039). Shows only what the server returns: the
// situation, the choices, and feedback on the choice made. No score, and no
// client code judges a decision (PDR-0001).
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { clearWorkDraft, saveWorkDraft } from '@/lib/workDraft';
import { CONSENT_TERMS, Consent, Failure, Problem, Radios, SENIORITIES, SeniorityRadios, WORK_MIN, Waiting, readDraft, type Seniority } from '@/components/practice/practiceUi';
import { Coach, EarlierTalks, type CoachAccess } from '@/components/practice/Coach';
import { PageShell, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Week = NonNullable<inferRouterOutputs<AppRouter>['levav28']['current']['week']>;
type Profile = NonNullable<inferRouterOutputs<AppRouter>['levav28']['current']['profile']>;
type SetUpMutation = ReturnType<typeof trpc.levav28.setUp.useMutation>;
type Fallback = NonNullable<inferRouterOutputs<AppRouter>['levav28']['setUp']['fallback']>;
type Day = Week['days'][number];
type Inputs = inferRouterInputs<AppRouter>['levav28'];
type Level = Inputs['startReadyMade']['level'];

const LEVELS: { value: Level; label: CopyKey }[] = [
  { value: 'staff_accountant', label: 'practice.ready.staff_accountant' },
  { value: 'senior_accountant', label: 'practice.ready.senior_accountant' },
  { value: 'accounting_manager', label: 'practice.ready.accounting_manager' },
  { value: 'stores_supervisor', label: 'practice.ready.stores_supervisor' },
  { value: 'stores_manager', label: 'practice.ready.stores_manager' },
  { value: 'general', label: 'practice.ready.general' },
];
/** Starts from the profile. Shows everything that will be sent, so nobody describes their work twice. */
function FromProfile({ profile, busy, setUp, onOther }: { profile: Profile; busy: boolean; setUp: SetUpMutation; onOther: () => void }) {
  const [seniority, setSeniority] = useState<Seniority | null>(null);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const position = profile.seniority ?? seniority;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    const firstWrong = !position ? 'input[name=seniority]' : !consent ? '#practice-consent' : null;
    if (firstWrong) return form.current?.querySelector<HTMLElement>(firstWrong)?.focus();
    setUp.mutate({ profileVersion: profile.version, seniority: position!, consent: true, terms: CONSENT_TERMS });
  }

  const details = [
    [t('practice.profile.jobs'), profile.jobTitles.join(', ')],
    [t('practice.profile.skills'), profile.skills.join(', ')],
    [t('practice.profile.province'), profile.province ?? ''],
    [t('practice.profile.position'), profile.seniority ? t(SENIORITIES.find((s) => s.value === profile.seniority)!.label) : ''],
  ].filter(([, value]) => value);

  return (
    <form ref={form} onSubmit={submit} noValidate className="mt-8 max-w-xl space-y-6 border-t border-ink pt-6">
      <div>
        <p className="label-mono text-ink-muted">{t('practice.profile.label')}</p>
        <h2 className="mt-2 font-display text-2xl text-ink">{profile.headline}</h2>
        <p className="mt-2 text-base text-ink/80">{t('practice.profile.body')}</p>
        {details.length > 0 && (
          <dl className="mt-4 divide-y divide-rule border-y border-rule text-base">
            {details.map(([name, value]) => (
              <div key={name} className="py-2.5 sm:flex sm:gap-4">
                <dt className="shrink-0 text-ink/70 sm:w-36">{name}</dt>
                <dd className="text-ink">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <Link to="/profile/create" className="mt-2 inline-flex min-h-11 items-center font-medium text-[#8A4316] underline underline-offset-4">{t('practice.profile.edit')}</Link>
      </div>
      {!profile.seniority && <SeniorityRadios value={seniority} onChange={setSeniority} missing={tried && !seniority} />}
      <Consent checked={consent} onChange={setConsent} error={tried && !consent ? t('practice.error.consent') : null} />
      <div>
        <button type="submit" className={`${primaryButton} w-full sm:w-auto`} aria-disabled={busy}>{t('practice.profile.submit')}</button>
        <button type="button" className={`${secondaryButton} mt-2 w-full sm:ml-2 sm:mt-0 sm:w-auto`} disabled={busy} onClick={onOther}>{t('practice.profile.other')}</button>
        <Waiting show={setUp.isPending}>{t('practice.creating')}</Waiting>
        <Failure error={setUp.error} stage="setUp" onRetry={() => setUp.reset()} />
      </div>
    </form>
  );
}

function FromWords({ busy, setUp, onProfile }: { busy: boolean; setUp: SetUpMutation; onProfile: (() => void) | null }) {
  const [draft] = useState(readDraft);
  const [work, setWork] = useState(draft.work);
  const [goal, setGoal] = useState(draft.goal);
  const [seniority, setSeniority] = useState<Seniority | null>(draft.seniority);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const workError = tried && work.trim().length < WORK_MIN;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTried(true);
    const firstWrong = work.trim().length < WORK_MIN ? '#practice-work' : !seniority ? 'input[name=seniority]' : !consent ? '#practice-consent' : null;
    // A failed submit takes focus to the first field to fix, so its error is read out.
    if (firstWrong) return form.current?.querySelector<HTMLElement>(firstWrong)?.focus();
    saveWorkDraft({ work: work.trim(), goal: goal.trim(), seniority });
    setUp.mutate({ work: work.trim(), goal: goal.trim(), seniority: seniority!, consent: true, terms: CONSENT_TERMS });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="mt-8 max-w-xl space-y-6 border-t border-ink pt-6">
      <h2 className="font-display text-2xl text-ink">{t('practice.form.title')}</h2>
      {onProfile && <button type="button" className={secondaryButton} disabled={busy} onClick={onProfile}>{t('practice.profile.use')}</button>}
      <div>
        <label htmlFor="practice-work" className="text-base font-medium text-ink">{t('practice.form.work')}</label>
        <p id="practice-work-help" className="mt-1 text-sm text-ink/70">{t('practice.form.work.help')}</p>
        <textarea
          id="practice-work" rows={3} maxLength={600} value={work} onChange={(e) => setWork(e.target.value)}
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
      <SeniorityRadios value={seniority} onChange={setSeniority} missing={tried && !seniority} />
      <Consent checked={consent} onChange={setConsent} error={tried && !consent ? t('practice.error.consent') : null} />
      <div>
        <button type="submit" className={`${primaryButton} w-full sm:w-auto`} aria-disabled={busy}>{t('practice.form.submit')}</button>
        <Waiting show={setUp.isPending}>{t('practice.creating')}</Waiting>
        <Failure error={setUp.error} stage="setUp" onRetry={() => setUp.reset()} />
      </div>
    </form>
  );
}

const summaryClass = 'inline-flex min-h-11 cursor-pointer items-center rounded-md font-medium text-[#8A4316] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]';

function SetUp({ aiAvailable, nextPersonalWeek, profile, onWeek, onBack }: { aiAvailable: boolean; nextPersonalWeek: Date | null; profile: Profile | null; onWeek: (week: Week) => void; onBack: (() => void) | null }) {
  const [other, setOther] = useState(false);
  const [level, setLevel] = useState<Level | null>(null);
  const [triedLevel, setTriedLevel] = useState(false);
  const utils = trpc.useUtils();
  const setUp = trpc.levav28.setUp.useMutation({
    onSuccess: (week) => { if (!week.fallback) clearWorkDraft(); onWeek(week); },
    // Show the new details before anything can be sent.
    onError: (error) => { if (error.message === 'LEVAV28_PROFILE_CHANGED') void utils.levav28.current.invalidate(); },
  });
  const ready = trpc.levav28.startReadyMade.useMutation({ onSuccess: onWeek });
  const busy = setUp.isPending || ready.isPending;
  const canWrite = aiAvailable && !nextPersonalWeek;

  function submitReady(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setTriedLevel(true);
    if (level) ready.mutate({ level });
  }

  const readyMade = (
    <form onSubmit={submitReady} noValidate>
      <p className="mb-5 mt-2 text-base text-ink/75">{t('practice.ready.body')}</p>
      <Radios
        name="level" legend={t('practice.ready.legend')} value={level} onChange={setLevel}
        options={LEVELS.map((l) => ({ value: l.value, label: t(l.label) }))}
        error={triedLevel && !level ? t('practice.error.seniority') : null}
      />
      <button type="submit" className={`${secondaryButton} mt-5 w-full sm:w-auto`} aria-disabled={busy}>{t('practice.ready.start')}</button>
      <Failure error={ready.error} stage="setUp" onRetry={() => ready.reset()} />
    </form>
  );

  const switchTo = (value: boolean) => { setUp.reset(); setOther(value); };
  return (
    <>
      {onBack && <button type="button" className={`${secondaryButton} mt-6`} disabled={busy} onClick={onBack}>{t('practice.back')}</button>}
      {nextPersonalWeek && <p className="mt-8 max-w-xl text-lg leading-relaxed text-ink/85">{t('practice.personal.next', { date: formatDate(nextPersonalWeek) })}</p>}
      {canWrite && (profile && !other
        ? <FromProfile key={profile.version} profile={profile} busy={busy} setUp={setUp} onOther={() => switchTo(true)} />
        : <FromWords busy={busy} setUp={setUp} onProfile={profile ? () => switchTo(false) : null} />)}
      {/* A personal week comes first. Ready-made weeks stay for anyone who prefers no AI. */}
      {canWrite ? (
        <details className="mt-10 max-w-xl border-t border-rule pt-2">
          <summary className={summaryClass}>{t('practice.ready.title')}</summary>
          {readyMade}
        </details>
      ) : (
        <section aria-labelledby="practice-ready" className="mt-10 max-w-xl border-t border-ink pt-6">
          <h2 id="practice-ready" className="font-display text-2xl text-ink">{t('practice.ready.title')}</h2>
          {readyMade}
        </section>
      )}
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

function Player({ week, coach, fallback, arrived, onWeek, onRestart }: { week: Week; coach: CoachAccess; fallback: Fallback | null; /** The person has just set this week up, so its first screen must be brought to them. */ arrived: boolean; onWeek: (week: Week) => void; onRestart: () => void }) {
  const open = trpc.levav28.openDay.useMutation({ onSuccess: onWeek });
  const [talking, setTalking] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const day = week.days.at(-1);
  const answered = Boolean(day?.answer);
  const stage = `${day?.day ?? 0}`;
  const record = useRef<HTMLDivElement>(null);
  const wasAnswered = useRef(answered);
  // The Decide button goes once it is used, so focus moves to what the decision showed.
  useEffect(() => {
    if (answered && !wasAnswered.current) record.current?.focus();
    wasAnswered.current = answered;
  }, [answered]);
  const first = useRef(true);

  // Each new day starts at the top and its heading takes focus, so it is read out.
  useEffect(() => {
    const opening = first.current;
    first.current = false;
    if (opening && !arrived) return;
    window.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [stage, week.finished, arrived]);

  const openNext = (label: string) => (
    <>
      <button type="button" className={`${talking ? secondaryButton : primaryButton} w-full sm:w-auto`} aria-disabled={open.isPending} onClick={() => !open.isPending && open.mutate({ weekId: week.id })}>{label}</button>
      {/* Ready-made days open at once; only written days need the long wait explained. */}
      <Waiting show={open.isPending && week.source === 'generated'}>{t('practice.writing')}</Waiting>
      <Failure error={open.error} stage="day" onRetry={() => open.reset()} />
    </>
  );

  if (!day) {
    return (
      <section aria-labelledby="practice-check" className="mt-8 max-w-xl border-t border-ink pt-6">
        {fallback
          ? <p id="practice-fallback" className="mb-5 border-l-2 border-[#A8541F] pl-4 text-base leading-relaxed text-ink">{t(`practice.fallback.${fallback}`)}</p>
          : <p className="label-mono text-ink-muted">{t('practice.check.title')}</p>}
        <h2 id="practice-check" ref={heading} tabIndex={-1} aria-describedby={fallback ? 'practice-fallback' : undefined} className="mt-2 font-display text-2xl text-ink focus:outline-none">{week.title}</h2>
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
              <Coach week={week} day={d} access={coach} folded onWeek={onWeek} />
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
      {day.standIn && <p className="mt-2 text-sm leading-relaxed text-ink/75">{t('practice.standIn')}</p>}
      <p className="mt-4 text-base font-semibold text-ink">{t('practice.from', { name: day.from.name, role: day.from.role })}</p>
      <p className="mt-2 text-lg leading-relaxed text-ink">{day.stimulus}</p>
      <div ref={record} tabIndex={-1} className="focus:outline-none">{answered && <DayRecord day={day} />}</div>
      {answered && <Coach key={day.day} week={week} day={day} access={coach} onWeek={onWeek} onTalking={setTalking} />}
      {answered
        ? <div className="mt-6">{openNext(t('practice.next', { day: day.day + 1 }))}</div>
        : <Decision key={day.day} week={week} day={day} onWeek={onWeek} />}
      <details className="mt-8 border-t border-rule pt-2">
        <summary className={summaryClass}>{t('practice.workplace')}</summary>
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
  const [arrivedAt, setArrivedAt] = useState<string | null>(null);
  /** Why the week just started is ready-made. Said once, on its first screen. */
  const [fallback, setFallback] = useState(useLocation().state as { weekId: string; why: Fallback } | null);
  const onWeek = (result: Week & { fallback?: Fallback | null }) => {
    const { fallback: why, ...week } = result;
    if (why) setFallback({ weekId: week.id, why });
    utils.levav28.current.setData(undefined, (old) => ({
      aiAvailable: old?.aiAvailable ?? false,
      // A saved reply means the person agreed; the next one need not ask again.
      coach: { available: old?.coach.available ?? false, agreed: (old?.coach.agreed ?? false) || week.days.some((d) => d.coach.turns.length > 0), earlierTalks: old?.coach.earlierTalks ?? false },
      nextPersonalWeek: old?.nextPersonalWeek ?? null, profile: old?.profile ?? null, week }));
    setRestarting(false);
    if (current.data?.week?.id !== week.id) { setArrivedAt(week.id); if (current.data?.week) void utils.levav28.current.invalidate(); }
  };
  // When the next personal week opens may have changed since the page loaded.
  // So are the talks with the coach that a new week leaves behind.
  const restart = () => { setRestarting(true); void utils.levav28.current.invalidate(); };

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
    body = <Player key={current.data.week.id} week={current.data.week} coach={current.data.coach} arrived={arrivedAt === current.data.week.id} fallback={fallback?.weekId === current.data.week.id ? fallback.why : null} onWeek={onWeek} onRestart={restart} />;
  } else {
    body = <SetUp aiAvailable={current.data.aiAvailable} nextPersonalWeek={current.data.nextPersonalWeek} profile={current.data.profile} onWeek={onWeek} onBack={current.data.week ? () => setRestarting(false) : null} />;
  }

  return (
    <PageShell narrow>
      <h1 className="font-display text-3xl text-ink sm:text-4xl">{t('practice.title')}</h1>
      {!underWay && <p className="mt-3 max-w-xl text-lg leading-relaxed text-ink/85">{t('practice.intro')}</p>}
      {!underWay && <p className="mt-2 max-w-xl text-base text-ink/85">{t('practice.pace')}</p>}
      <p className="mt-4 max-w-xl text-sm font-medium text-ink">{t('practice.label')}</p>
      {!underWay && <p className="mt-1 max-w-xl text-sm text-ink/75">{t('practice.optional')}</p>}
      {body}
      {current.data?.coach.earlierTalks && <EarlierTalks exceptWeekId={current.data.week?.id} />}
    </PageShell>
  );
}
