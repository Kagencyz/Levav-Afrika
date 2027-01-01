import { useCallback, useRef, useState, type FormEvent } from 'react';
import { m as motion, AnimatePresence } from 'framer-motion';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { BriefcaseBusiness, FileText, Check, ChevronRight, ChevronLeft, Loader2, Target, UserRound } from 'lucide-react';
import { toast } from 'sonner';
import { trpc } from '@/providers/trpc';
import GlassCard from '@/components/GlassCard';
import { AgeCheckbox } from '@/components/AgeConfirmation';
import { CONSENT_TERMS, Consent, Failure, Problem, SeniorityRadios, WORK_MIN, Waiting, readDraft, type Seniority } from '@/components/practice/practiceUi';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { t } from '@/copy';
import { clearWorkDraft, saveWorkDraft } from '@/lib/workDraft';
import {
  OFFERED_GOALS,
  PERSONAL_STATUSES,
  destinationForGoals,
  isGoalSlug,
  type GoalSlug,
  type StatusSlug,
} from '@/lib/onboardingRouting';

/**
 * Preference selection after account creation (upgrade brief §3):
 * step 1 — what do you want to do (multi-select goals, first = primary);
 * step 2 — personal status, then saves via onboarding.complete;
 * step 3 — for people here for work, their CV: uploaded or typed once, then used for every application
 * (PDR-0070). Later is always allowed;
 * step 4 — only for those who leave the CV for later, what they do, which starts a Levav 28 week made
 * for it (PDR-0039). With a profile, Levav 28 uses that instead. It can always be skipped.
 */
function WorkStep({ onSkip }: { onSkip: () => void }) {
  const navigate = useNavigate();
  const utils = trpc.useUtils();
  const [draft] = useState(readDraft);
  const [work, setWork] = useState(draft.work);
  const [seniority, setSeniority] = useState<Seniority | null>(draft.seniority);
  const [consent, setConsent] = useState(false);
  const [tried, setTried] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const setUp = trpc.levav28.setUp.useMutation({
    onSuccess: async ({ id, fallback }) => {
      if (!fallback) clearWorkDraft();
      await utils.levav28.current.invalidate();
      navigate('/levav28', { state: fallback ? { weekId: id, why: fallback } : null });
    },
  });
  const workError = tried && work.trim().length < WORK_MIN;

  function submit(event: FormEvent) {
    event.preventDefault();
    if (setUp.isPending) return;
    setTried(true);
    const firstWrong = work.trim().length < WORK_MIN ? '#welcome-work' : !seniority ? 'input[name=seniority]' : !consent ? '#practice-consent' : null;
    if (firstWrong) return form.current?.querySelector<HTMLElement>(firstWrong)?.focus();
    saveWorkDraft({ work: work.trim(), goal: '', seniority });
    setUp.mutate({ work: work.trim(), seniority: seniority!, consent: true, terms: CONSENT_TERMS });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="space-y-6">
      <div>
        <label htmlFor="welcome-work" className="text-base font-medium text-ink">{t('practice.form.work')}</label>
        <p id="welcome-work-help" className="mt-1 text-sm text-ink/70">{t('practice.form.work.help')}</p>
        <textarea
          id="welcome-work" rows={2} maxLength={600} value={work} onChange={(e) => setWork(e.target.value)}
          aria-invalid={workError || undefined}
          aria-describedby={workError ? 'welcome-work-help welcome-work-error' : 'welcome-work-help'}
          className={`${fieldClass} mt-2`}
        />
        {workError && <Problem id="welcome-work-error">{t('practice.error.work')}</Problem>}
      </div>
      <SeniorityRadios value={seniority} onChange={setSeniority} missing={tried && !seniority} />
      <Consent checked={consent} onChange={setConsent} error={tried && !consent ? t('welcome.work.consent.error') : null} />
      <div>
        <button type="submit" className={`${primaryButton} w-full`} aria-disabled={setUp.isPending}>{t('practice.profile.submit')}</button>
        <button type="button" className={`${secondaryButton} mt-2 w-full`} disabled={setUp.isPending} onClick={onSkip}>{t('welcome.work.skip')}</button>
        <Waiting show={setUp.isPending}>{t('practice.creating')}</Waiting>
        <Failure error={setUp.error} stage="setUp" onRetry={() => setUp.reset()} />
      </div>
    </form>
  );
}

export default function Welcome() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // A goal carried from a landing-page path card pre-selects itself.
  const seedGoal = searchParams.get('goal');
  const [goals, setGoals] = useState<GoalSlug[]>(isGoalSlug(seedGoal) ? [seedGoal] : []);
  const [status, setStatus] = useState<StatusSlug | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const opened = useRef(false);
  /** Each step after the first view starts at its heading, not wherever the last one was scrolled to. */
  const bringToStep = useCallback((heading: HTMLHeadingElement | null) => {
    if (!heading) return;
    if (opened.current) { window.scrollTo({ top: 0 }); heading.focus({ preventScroll: true }); }
    opened.current = true;
  }, []);

  const [ageConfirmed, setAgeConfirmed] = useState(false);
  const completeMutation = trpc.onboarding.complete.useMutation();
  const confirmAge = trpc.onboarding.confirmAge.useMutation();
  const practice = trpc.levav28.current.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  // Offered only to people here for their own work, and only when a week can be written now.
  const offersWork = Boolean(practice.data?.aiAvailable && !practice.data.week) && goals.some((g) => g === 'find-job' || g === 'develop');
  const own = trpc.talent.getOwnProfile.useQuery(undefined, { retry: false });
  const forWork = goals.some((g) => g === 'find-job' || g === 'develop' || g === 'find-quickwork');
  const offersCv = forWork && own.isSuccess && !own.data;
  const total = 2 + Number(offersCv) + Number(offersWork);
  const afterCv = () => (offersWork ? setStep(4) : navigate(destinationForGoals(goals)));

  const toggleGoal = (slug: GoalSlug) => {
    setGoals((prev) =>
      prev.includes(slug) ? prev.filter((g) => g !== slug) : [...prev, slug]
    );
  };

  const handleFinish = async () => {
    if (!status || !ageConfirmed) return;
    try {
      await confirmAge.mutateAsync();
      await completeMutation.mutateAsync({ goals, personalStatus: status });
      toast.success(t('welcome.done'));
      if (offersCv) setStep(3);
      else if (offersWork) setStep(4);
      else navigate(destinationForGoals(goals));
    } catch (err) {
      console.error('Failed to save onboarding preferences', err);
      toast.error(confirmAge.isError ? t('age.error') : t('welcome.error'));
    }
  };

  return (
    <div className="min-h-[calc(100dvh-72px)] flex items-center justify-center px-4 py-12 pb-24 md:pb-12">
      <motion.div
        className="w-full max-w-xl"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="text-center mb-8">
          <h1 className="text-2xl sm:text-3xl font-bold text-ink mb-2 font-display">
            {t('welcome.title')}
          </h1>
          <p className="text-sm text-ink/65">
            {step === 1 ? t('onboarding.intentions.help') : step === 2 ? t('onboarding.situation.help') : step === 3 ? t('welcome.cv.help') : t('welcome.work.help')}
          </p>
        </div>

        <GlassCard className="p-6 sm:p-8" hover={false}>
          <AnimatePresence mode="wait">
            {step === 1 ? (
              <motion.div
                key="goals"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-9 h-9 rounded-xl bg-[#A8541F]/10 border border-[#A8541F]/20 flex items-center justify-center">
                    <Target size={17} className="text-[#8A4316]" />
                  </div>
                  <h2 ref={bringToStep} tabIndex={-1} className="text-base font-semibold text-ink font-display focus:outline-none">{t('welcome.goals.heading')}</h2>
                  <span className="ml-auto text-xs text-ink/65">{t('welcome.step', { current: 1, total })}</span>
                </div>

                <div className="space-y-2.5 mb-6">
                  {OFFERED_GOALS.map((goal) => {
                    const selected = goals.includes(goal.slug);
                    const isPrimary = goals[0] === goal.slug;
                    return (
                      <button
                        key={goal.slug}
                        type="button"
                        onClick={() => toggleGoal(goal.slug)}
                        className={`w-full flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-all ${
                          selected
                            ? 'border-[#A8541F]/50 bg-[#A8541F]/[0.08]'
                            : 'border-rule hover:border-ink/[0.18] bg-ink/[0.02]'
                        }`}
                      >
                        <span
                          className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                            selected ? 'bg-[#A8541F] border-[#A8541F]' : 'border-ink/[0.2]'
                          }`}
                        >
                          {selected && <Check size={13} strokeWidth={3} className="text-ink" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-ink">{goal.label}</span>
                        </span>
                        {isPrimary && (
                          <span className="text-[9px] font-semibold uppercase tracking-wider text-[#8A4316] bg-[#A8541F]/10 border border-[#A8541F]/25 rounded-md px-1.5 py-0.5 shrink-0">
                            {t('welcome.primary.badge')}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={goals.length === 0}
                  onClick={() => setStep(2)}
                  className="btn-lime w-full inline-flex items-center justify-center gap-2 py-3 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {t('welcome.action.continue')}
                  <ChevronRight size={16} />
                </button>
              </motion.div>
            ) : step === 3 ? (
              <motion.div key="cv" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }}>
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-9 h-9 rounded-xl bg-[#A8541F]/10 border border-[#A8541F]/20 flex items-center justify-center">
                    <FileText size={17} className="text-[#8A4316]" aria-hidden="true" />
                  </div>
                  <h2 ref={bringToStep} tabIndex={-1} className="text-base font-semibold text-ink font-display focus:outline-none">{t('welcome.cv.heading')}</h2>
                  <span className="ml-auto text-xs text-ink/65">{t('welcome.step', { current: 3, total })}</span>
                </div>
                <p className="leading-relaxed text-ink/85">{t('welcome.cv.body')}</p>
                <Link to="/profile/create" className={`${primaryButton} mt-6 w-full`}>{t('welcome.cv.start')}</Link>
                <button type="button" className={`${secondaryButton} mt-2 w-full`} onClick={afterCv}>{t('welcome.cv.later')}</button>
              </motion.div>
            ) : step === 4 ? (
              <motion.div
                key="work"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-9 h-9 rounded-xl bg-[#A8541F]/10 border border-[#A8541F]/20 flex items-center justify-center">
                    <BriefcaseBusiness size={17} className="text-[#8A4316]" aria-hidden="true" />
                  </div>
                  <h2 ref={bringToStep} tabIndex={-1} className="text-base font-semibold text-ink font-display focus:outline-none">{t('welcome.work.heading')}</h2>
                  <span className="ml-auto text-xs text-ink/65">{t('welcome.step', { current: total, total })}</span>
                </div>
                <WorkStep onSkip={() => navigate(destinationForGoals(goals))} />
              </motion.div>
            ) : (
              <motion.div
                key="status"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex items-center gap-2.5 mb-5">
                  <div className="w-9 h-9 rounded-xl bg-[#0E5A47]/10 border border-[#0E5A47]/25 flex items-center justify-center">
                    <UserRound size={17} className="text-[#0E5A47]" />
                  </div>
                  <h2 ref={bringToStep} tabIndex={-1} className="text-base font-semibold text-ink font-display focus:outline-none">{t('welcome.status.heading')}</h2>
                  <span className="ml-auto text-xs text-ink/65">{t('welcome.step', { current: 2, total })}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-6">
                  {PERSONAL_STATUSES.map((s) => (
                    <button
                      key={s.slug}
                      type="button"
                      onClick={() => setStatus(s.slug)}
                      className={`rounded-xl border px-4 py-3 text-sm font-medium text-left transition-all ${
                        status === s.slug
                          ? 'border-[#A8541F]/50 bg-[#A8541F]/10 text-[#8A4316]'
                          : 'border-rule text-ink/70 hover:border-ink/[0.18] bg-ink/[0.02]'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <div className="mb-6">
                  <AgeCheckbox checked={ageConfirmed} onChange={setAgeConfirmed} />
                </div>

                <div className="flex flex-col gap-3">
                  <button
                    type="button"
                    disabled={!status || !ageConfirmed || completeMutation.isPending || confirmAge.isPending}
                    onClick={handleFinish}
                    className="btn-lime w-full inline-flex items-center justify-center gap-2 py-3 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    {completeMutation.isPending ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        {t('welcome.saving')}
                      </>
                    ) : (
                      <>
                        {offersCv || offersWork ? t('welcome.action.continue') : t('welcome.action.finish')}
                        <ChevronRight size={16} />
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="inline-flex items-center justify-center gap-1.5 text-sm text-ink/65 hover:text-ink transition-colors py-1.5"
                  >
                    <ChevronLeft size={15} />
                    {t('welcome.action.back')}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </GlassCard>
      </motion.div>
    </div>
  );
}
