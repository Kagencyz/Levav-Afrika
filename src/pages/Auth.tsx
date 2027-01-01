import { LegalLink } from '@/components/LegalPage';
import { useState, useRef, useCallback, useEffect } from 'react';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { m as motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Link, useSearchParams, useNavigate } from 'react-router';
import { safeNext } from '@/lib/pledgeGate';
import { Eye, EyeOff, ArrowRight, Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { sanitizeInput, isValidEmail } from '@/lib/safeJSON';
import { StableInput } from '@/components/StableInputs';
import { trpc } from '@/providers/trpc';
import OfflineBanner from '@/components/OfflineBanner';
import { PeopleSlider } from '@/components/brand/PeopleSlider';
import { EMPLOYER_SLIDES, TALENT_SLIDES } from '@/lib/peopleSlides';
import { t } from '@/copy';

/** Rate limit: max attempts before cooldown */
const MAX_ATTEMPTS = 5;
/** Rate limit cooldown in ms (30 seconds) */
const RATE_LIMIT_COOLDOWN_MS = 30000;

interface FormErrors {
  [key: string]: string;
}

const MAX_EMAIL_LENGTH = 254;
const MAX_PASSWORD_LENGTH = 128;
const MAX_NAME_LENGTH = 100;

/** A white field with an edge that shows on paper (3:1 or better), and a copper ring while typing. */
const fieldClass = (invalid: boolean, extra = '') =>
  `min-h-[3.25rem] w-full rounded-xl border bg-white px-4 text-base text-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-muted focus:ring-2 focus:ring-copper/25 ${
    invalid ? 'border-red-800 focus:border-red-800' : 'border-[#8C8478] focus:border-copper'
  } ${extra}`;

/** A stable ref, so the heading takes focus once when it appears and not on every render. */
const focusOnce = (node: HTMLElement | null) => node?.focus({ preventScroll: true });

export default function Auth() {
  const reduceMotion = useReducedMotion();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const initialMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
  const intent = searchParams.get('intent') === 'employer' ? 'employer' : 'general';
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);

  // Keep mode in sync when a nav link changes ?mode= while already mounted.
  useEffect(() => {
    const urlMode = searchParams.get('mode') === 'signup' ? 'signup' : 'login';
    setMode(urlMode);
  }, [searchParams]);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    confirmPassword: '',
  });

  const utils = trpc.useUtils();
  const registerMutation = trpc.auth.register.useMutation();
  const loginMutation = trpc.auth.login.useMutation();
  const resendMutation = trpc.auth.resendConfirmation.useMutation();

  useEffect(() => {
    if (searchParams.get('confirmed') === '1') {
      toast.success(t('auth.verify.confirmed'));
    }
    if (searchParams.get('error_code') === 'otp_expired') {
      toast.error(t('auth.verify.expired'));
      setMode('signup');
    }
  }, [searchParams]);

  // SECURITY FIX: Rate limiting state
  const attemptCountRef = useRef(0);
  const rateLimitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [rateLimitCountdown, setRateLimitCountdown] = useState(0);

  const clearRateLimit = useCallback(() => {
    attemptCountRef.current = 0;
    setIsRateLimited(false);
    setRateLimitCountdown(0);
    if (rateLimitTimerRef.current) {
      clearTimeout(rateLimitTimerRef.current);
      rateLimitTimerRef.current = null;
    }
  }, []);

  const startRateLimit = useCallback(() => {
    setIsRateLimited(true);
    setRateLimitCountdown(RATE_LIMIT_COOLDOWN_MS / 1000);
    const interval = setInterval(() => {
      setRateLimitCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          clearRateLimit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    rateLimitTimerRef.current = setTimeout(() => {
      clearInterval(interval);
      clearRateLimit();
    }, RATE_LIMIT_COOLDOWN_MS);
  }, [clearRateLimit]);

  const validateForm = (): boolean => {
    const newErrors: FormErrors = {};

    if (mode === 'signup') {
      const firstName = formData.firstName.trim();
      const lastName = formData.lastName.trim();

      if (!firstName) {
        newErrors.firstName = t('auth.validation.firstname.required');
      }

      if (!lastName) {
        newErrors.lastName = t('auth.validation.lastname.required');
      }
    }

    const email = formData.email.trim();
    if (!email) {
      newErrors.email = t('auth.validation.email.required');
    } else if (!isValidEmail(email)) {
      newErrors.email = t('auth.validation.email.invalid');
    }

    const password = formData.password;
    if (!password) {
      newErrors.password = t('auth.validation.password.required');
    } else if (mode === 'signup' && password.length < 8) {
      newErrors.password = t('auth.validation.password.tooshort');
    }

    if (mode === 'signup') {
      if (!formData.confirmPassword) {
        newErrors.confirmPassword = t('auth.validation.confirmpassword.required');
      } else if (formData.password !== formData.confirmPassword) {
        newErrors.confirmPassword = t('auth.validation.password.mismatch');
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  /** Takes the person to the first field that needs changing. */
  const focusFirstError = () => requestAnimationFrame(() => document.querySelector<HTMLElement>('form [aria-invalid="true"]')?.focus());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    // SECURITY FIX: Check rate limit before processing
    if (isRateLimited) {
      toast.error(t('auth.throttle.message', { seconds: rateLimitCountdown }));
      return;
    }
    if (attemptCountRef.current >= MAX_ATTEMPTS) {
      startRateLimit();
      toast.error(t('auth.throttle.message', { seconds: RATE_LIMIT_COOLDOWN_MS / 1000 }));
      return;
    }

    if (!validateForm()) {
      focusFirstError();
      return;
    }

    // Increment attempt counter for rate limiting
    attemptCountRef.current += 1;

    setIsLoading(true);

    const email = formData.email.trim().toLowerCase();

    try {
      if (mode === 'signup') {
        const name = sanitizeInput(
          `${formData.firstName} ${formData.lastName}`.trim()
        );
        const result = await registerMutation.mutateAsync({
          email,
          password: formData.password,
          name,
          intent,
        });
        if (result.requiresEmailConfirmation) {
          attemptCountRef.current = 0;
          toast.success(t('auth.success.registered'));
          setConfirmationEmail(email);
          setFormData((current) => ({ ...current, password: '', confirmPassword: '' }));
          return;
        }
        // No token to store — the server set it as an httpOnly cookie.
        await utils.auth.me.fetch().catch(() => null);
        await utils.auth.me.invalidate();
        attemptCountRef.current = 0;
        toast.success(t('auth.success.registered'));
        // Preference selection next (upgrade brief §3); a goal carried from
        // a landing-page path card rides along to pre-select itself.
        const goal = searchParams.get('goal');
        if (intent === 'employer') {
          navigate('/employers');
        } else {
          navigate(goal ? `/welcome?goal=${encodeURIComponent(goal)}` : '/welcome');
        }
      } else {
        await loginMutation.mutateAsync({
          email,
          password: formData.password,
        });
        // No token to store — the server set it as an httpOnly cookie.
        await utils.auth.me.fetch().catch(() => null);
        await utils.auth.me.invalidate();
        attemptCountRef.current = 0;
        toast.success(t('auth.success.signedin'));
        const next = searchParams.get('next');
        navigate(next ? safeNext(next) : intent === 'employer' ? '/employers' : '/dashboard');
      }
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : '';
      // Only ever surface known, safe, user-facing messages from the server.
      // Anything else (network failures, browser/library internals, an
      // unexpected server error) must never be shown verbatim — it can leak
      // implementation details and is rarely meaningful to the user.
      if (/email already registered/i.test(rawMessage)) {
        setErrors({ email: t('auth.error.duplicate') });
      } else if (/invalid email or password/i.test(rawMessage)) {
        setErrors({ password: t('auth.error.credentials') });
      } else if (/^SIGN_IN_WAIT \d+$/.test(rawMessage)) {
        setErrors({ password: t('auth.throttle.wait', { minutes: rawMessage.split(' ')[1]! }) });
      } else if (/confirmation email limit reached/i.test(rawMessage)) {
        toast.error(t('auth.error.ratelimited'));
      } else {
        toast.error(t('auth.error.generic'));
      }
    } finally {
      setIsLoading(false);
      focusFirstError();
    }
  };

  // The page has no shared layout to do this on arrival.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  const toggleMode = () => {
    setErrors({});
    setMode((prev) => (prev === 'login' ? 'signup' : 'login'));
  };

  const slides = intent === 'employer' ? EMPLOYER_SLIDES : TALENT_SLIDES;
  const isSignup = mode === 'signup' && !confirmationEmail;
  const switchAction = mode === 'login' ? t('auth.switch.tosignup.action') : t('auth.switch.tosignin.action');
  const switchPrompt = mode === 'login' ? t('auth.switch.tosignup.prompt') : t('auth.switch.tosignin.prompt');

  return (
    <div className="min-h-dvh bg-paper font-body text-ink lg:grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
      <OfflineBanner />

      {/* Phones: the picture opens the page and the form slides over it. Laptops: it stays beside the form. */}
      <div className={`relative lg:sticky lg:top-0 lg:h-dvh lg:p-4 ${isSignup ? 'h-[clamp(13rem,30svh,17rem)]' : 'h-[clamp(17rem,42svh,24rem)]'}`}>
        <PeopleSlider key={intent} slides={slides} compact={isSignup} />
        <Link
          to="/"
          className="absolute left-0 top-0 z-10 rounded-br-3xl bg-paper py-3.5 pl-5 pr-6 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-copper lg:left-4 lg:top-4 lg:py-4 lg:pl-3 lg:pr-7"
        >
          <LevavLogo variant="compact" className="h-7 w-auto text-ink lg:h-9" />
        </Link>
      </div>

      <main className="relative z-10 -mt-8 flex flex-col rounded-t-[2rem] bg-paper px-5 pb-10 pt-8 sm:px-8 lg:mt-0 lg:min-h-dvh lg:rounded-none lg:px-12 lg:pb-12 lg:pt-8">
        {!confirmationEmail && (
          <div className="hidden items-center justify-end gap-4 lg:flex">
            <p className="text-sm text-ink-muted">{switchPrompt}</p>
            <button type="button" onClick={toggleMode} className="btn-outline-ink text-sm text-ink hover:bg-ink hover:text-paper">{switchAction}</button>
          </div>
        )}

        <div className="mx-auto my-auto w-full max-w-[26rem] lg:py-8">
          {!confirmationEmail && (
            <div className="mb-7 lg:mb-9">
              <h1 className="font-display text-[2.25rem] font-semibold leading-[1.02] tracking-[-0.04em] text-balance lg:text-5xl">
                {mode === 'login' ? t('auth.talent.signin.title') : intent === 'employer' ? t('auth.employer.signup.title') : t('auth.talent.signup.title')}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-ink-muted [overflow-wrap:anywhere]">
                {mode === 'login'
                  ? t('auth.talent.signin.subtitle')
                  : intent === 'employer'
                    ? t('auth.employer.signup.subtitle')
                    : t('auth.talent.signup.subtitle')}
              </p>
            </div>
          )}

          {confirmationEmail ? (
            <div className="space-y-6" aria-live="polite">
              <MailCheck className="w-12 h-12 text-malachite" />
              <div>
                <h1 ref={focusOnce} tabIndex={-1} className="font-display text-4xl font-semibold tracking-[-0.035em] text-ink outline-none">{t('auth.verify.heading')}</h1>
                <p className="mt-3 text-base leading-relaxed text-ink-muted [overflow-wrap:anywhere]">
                  {t('auth.verify.sentto', { email: confirmationEmail })}
                </p>
              </div>
              <button
                type="button"
                disabled={resendMutation.isPending}
                onClick={async () => {
                  try {
                    await resendMutation.mutateAsync({ email: confirmationEmail, intent });
                    toast.success(t('auth.verify.resend.sent'));
                  } catch (error) {
                    const message = error instanceof Error ? error.message : '';
                    toast.error(/wait before/i.test(message)
                      ? t('auth.verify.resend.toosoon')
                      : t('auth.verify.resend.failed'));
                  }
                }}
                className="btn-copper min-h-[3.25rem] w-full !rounded-xl disabled:opacity-50"
              >
                {resendMutation.isPending ? t('auth.verify.resend.sending') : t('auth.verify.resend.action')}
              </button>
              <button
                type="button"
                onClick={() => { setConfirmationEmail(null); setMode('login'); }}
                className="inline-flex min-h-11 items-center text-base font-medium text-copper-deep underline underline-offset-4"
              >
                {t('auth.verify.action.signin')}
              </button>
            </div>
          ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.form
              key={mode}
              onSubmit={handleSubmit}
              initial={reduceMotion ? false : { opacity: 0, x: mode === 'signup' ? 20 : -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: mode === 'signup' ? -20 : 20 }}
              transition={{ duration: 0.2 }}
              className="space-y-5"
            >
              {mode === 'signup' && (
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="auth-firstname" className="block text-sm font-medium text-ink mb-2">
                      {t('auth.field.firstname')}
                    </label>
                    <StableInput
                      type="text"
                      id="auth-firstname"
                      autoComplete="given-name"
                      value={formData.firstName}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setFormData({ ...formData, firstName: e.target.value });
                        if (errors.firstName) setErrors((prev) => { const n = { ...prev }; delete n.firstName; return n; });
                      }}
                      maxLength={MAX_NAME_LENGTH}
                      aria-invalid={!!errors.firstName}
 aria-describedby={errors.firstName ? 'auth-firstname-error' : undefined}
 className={fieldClass(!!errors.firstName)}
                    />
                    {errors.firstName && (
                      <p id="auth-firstname-error" role="alert" className="mt-1.5 text-sm text-red-800">{errors.firstName}</p>
                    )}
                  </div>
                  <div>
                    <label htmlFor="auth-lastname" className="block text-sm font-medium text-ink mb-2">
                      {t('auth.field.lastname')}
                    </label>
                    <StableInput
                      type="text"
                      id="auth-lastname"
                      autoComplete="family-name"
                      value={formData.lastName}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setFormData({ ...formData, lastName: e.target.value });
                        if (errors.lastName) setErrors((prev) => { const n = { ...prev }; delete n.lastName; return n; });
                      }}
                      maxLength={MAX_NAME_LENGTH}
                      aria-invalid={!!errors.lastName}
 aria-describedby={errors.lastName ? 'auth-lastname-error' : undefined}
 className={fieldClass(!!errors.lastName)}
                    />
                    {errors.lastName && (
                      <p id="auth-lastname-error" role="alert" className="mt-1.5 text-sm text-red-800">{errors.lastName}</p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-sm font-medium text-ink mb-2">
                  {t('auth.field.email')}
                </label>
                <StableInput
                  type="email"
                  id="auth-email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                    setFormData({ ...formData, email: e.target.value });
                    if (errors.email) setErrors((prev) => { const n = { ...prev }; delete n.email; return n; });
                  }}
                  placeholder={t('auth.placeholder.email')}
                  maxLength={MAX_EMAIL_LENGTH}
                  aria-invalid={!!errors.email}
 aria-describedby={errors.email ? 'auth-email-error' : undefined}
 className={fieldClass(!!errors.email)}
                />
                {errors.email && (
                  <p id="auth-email-error" role="alert" className="mt-1.5 text-sm text-red-800">{errors.email}</p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-ink mb-2">
                  {t('auth.field.password')}
                </label>
                <div className="relative">
                  <StableInput
                    type={showPassword ? 'text' : 'password'}
                    id="auth-password"
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={formData.password}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                      setFormData({ ...formData, password: e.target.value });
                      if (errors.password) setErrors((prev) => { const n = { ...prev }; delete n.password; return n; });
                    }}
                    placeholder={t('auth.placeholder.password')}
                    minLength={mode === 'signup' ? 8 : undefined}
                    maxLength={MAX_PASSWORD_LENGTH}
                    aria-invalid={!!errors.password}
 aria-describedby={errors.password ? 'auth-password-error' : undefined}
 className={fieldClass(!!errors.password, 'pr-14')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={t('auth.password.show')}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#5E584F] transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A8541F]"
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && (
                  <p id="auth-password-error" role="alert" className="mt-1.5 text-sm text-red-800">{errors.password}</p>
                )}
              </div>

              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-confirmpassword" className="block text-sm font-medium text-ink mb-2">
                    {t('auth.field.confirmpassword')}
                  </label>
                  <div className="relative">
                    <StableInput
                      type={showConfirmPassword ? 'text' : 'password'}
                      id="auth-confirmpassword"
                      autoComplete="new-password"
                      value={formData.confirmPassword}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                        setFormData({ ...formData, confirmPassword: e.target.value });
                        if (errors.confirmPassword) setErrors((prev) => { const n = { ...prev }; delete n.confirmPassword; return n; });
                      }}
                      placeholder={t('auth.placeholder.confirmpassword')}
                      minLength={mode === 'signup' ? 8 : undefined}
                      maxLength={MAX_PASSWORD_LENGTH}
                      aria-invalid={!!errors.confirmPassword}
 aria-describedby={errors.confirmPassword ? 'auth-confirmpassword-error' : undefined}
 className={fieldClass(!!errors.confirmPassword, 'pr-14')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={t('auth.password.show')}
                      aria-pressed={showConfirmPassword}
                      className="absolute right-1.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#5E584F] transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A8541F]"
                    >
                      {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p id="auth-confirmpassword-error" role="alert" className="mt-1.5 text-sm text-red-800">{errors.confirmPassword}</p>
                  )}
                </div>
              )}

              {mode === 'signup' && (
                <p className="text-sm leading-relaxed text-ink-muted">
                  {t('auth.signup.subtitle')}
                </p>
              )}

              {/* Rate limit warning */}
              {isRateLimited && (
                <p className="text-red-800 text-xs text-center">
                  {t('auth.throttle.message', { seconds: rateLimitCountdown })}
                </p>
              )}

              <button
                type="submit"
                className="btn-copper min-h-[3.25rem] w-full !rounded-xl text-base disabled:opacity-50"
                disabled={isLoading || isRateLimited}
              >
                {isLoading ? (
                  <><Loader2 size={16} className="animate-spin" aria-hidden="true" /><span className="sr-only">{t('global.state.loading')}</span></>
                ) : isRateLimited ? (
                  t('auth.throttle.action', { seconds: rateLimitCountdown })
                ) : mode === 'login' ? (
                  t('auth.login.action')
                ) : (
                  t('auth.signup.action')
                )}
                {!isLoading && !isRateLimited && <ArrowRight size={16} aria-hidden="true" />}
              </button>
              {mode === 'signup' && (
                <p className="text-sm leading-relaxed text-ink-muted">
                  {t('legal.agree.before')} <LegalLink to="/terms">{t('legal.terms')}</LegalLink>{t('legal.agree.middle')} <LegalLink to="/privacy">{t('legal.privacy')}</LegalLink>{t('legal.agree.after')}
                </p>
              )}
            </motion.form>
          </AnimatePresence>
          )}

          {!confirmationEmail && (
            <p className="mt-6 text-center text-base text-ink-muted lg:hidden">
              {switchPrompt}{' '}
              <button type="button" onClick={toggleMode} className="inline-flex min-h-11 items-center font-semibold text-copper-deep underline underline-offset-4">
                {switchAction}
              </button>
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
