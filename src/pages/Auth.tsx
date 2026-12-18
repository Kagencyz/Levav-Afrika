import { useState, useRef, useCallback, useEffect } from 'react';
import { LevavLogo } from '@/components/brand/LevavLogo';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams, useNavigate } from 'react-router';
import { safeNext } from '@/lib/pledgeGate';
import { Eye, EyeOff, ArrowRight, Loader2, MailCheck } from 'lucide-react';
import { toast } from 'sonner';
import { sanitizeInput, isValidEmail } from '@/lib/safeJSON';
import { StableInput } from '@/components/StableInputs';
import { trpc } from '@/providers/trpc';
import GlassCard from '@/components/GlassCard';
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

export default function Auth() {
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
    } else if (password.length < 6) {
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
      } else if (/confirmation email limit reached/i.test(rawMessage)) {
        toast.error(t('auth.error.ratelimited'));
      } else {
        toast.error(t('auth.error.generic'));
      }
    } finally {
      setIsLoading(false);
    }
  };

  const toggleMode = () => {
    setMode((prev) => (prev === 'login' ? 'signup' : 'login'));
  };

  return (
    <div className="min-h-[calc(100dvh-72px)] flex items-center justify-center px-4 py-12 pb-24 md:pb-12">
      <motion.div
        className="w-full max-w-md"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.19, 1, 0.22, 1] }}
      >
        {/* Header */}
        <div className="text-center mb-8">
          <LevavLogo variant="mark" decorative className="mx-auto mb-5 h-12 w-auto text-ink" />
          <h1 className="text-2xl font-bold text-ink mb-2">
            {mode === 'login' ? t('auth.talent.signin.title') : intent === 'employer' ? t('auth.employer.signup.title') : t('auth.talent.signup.title')}
          </h1>
          <p className="text-sm text-[#5E584F]">
            {mode === 'login'
              ? t('auth.talent.signin.subtitle')
              : intent === 'employer'
                ? t('auth.employer.signup.subtitle')
                : t('auth.talent.signup.subtitle')}
          </p>
        </div>

        <GlassCard className="p-6 sm:p-8" hover={false}>
          {confirmationEmail ? (
            <div className="text-center space-y-5" aria-live="polite">
              <MailCheck className="w-12 h-12 text-[#8A4316] mx-auto" />
              <div>
                <h2 className="text-xl font-semibold text-ink">{t('auth.verify.heading')}</h2>
                <p className="text-sm text-ink/65 mt-2">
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
                className="btn-lime w-full disabled:opacity-50"
              >
                {resendMutation.isPending ? t('auth.verify.resend.sending') : t('auth.verify.resend.action')}
              </button>
              <button
                type="button"
                onClick={() => { setConfirmationEmail(null); setMode('login'); }}
                className="text-sm text-ink/65 hover:text-ink"
              >
                {t('auth.verify.action.signin')}
              </button>
            </div>
          ) : (
          <AnimatePresence mode="wait">
            <motion.form
              key={mode}
              onSubmit={handleSubmit}
              initial={{ opacity: 0, x: mode === 'signup' ? 20 : -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: mode === 'signup' ? -20 : 20 }}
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
                      className={`w-full px-4 py-3 bg-ink/[0.03] border rounded-xl text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/50 transition-colors ${errors.firstName ? 'border-red-400/50 focus:border-red-400' : 'border-rule'}`}
                    />
                    {errors.firstName && (
                      <p className="text-red-800 text-xs mt-1.5">{errors.firstName}</p>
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
                      className={`w-full px-4 py-3 bg-ink/[0.03] border rounded-xl text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/50 transition-colors ${errors.lastName ? 'border-red-400/50 focus:border-red-400' : 'border-rule'}`}
                    />
                    {errors.lastName && (
                      <p className="text-red-800 text-xs mt-1.5">{errors.lastName}</p>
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
                  className={`w-full px-4 py-3 bg-ink/[0.03] border rounded-xl text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/50 transition-colors ${errors.email ? 'border-red-400/50 focus:border-red-400' : 'border-rule'}`}
                />
                {errors.email && (
                  <p className="text-red-800 text-xs mt-1.5">{errors.email}</p>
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
                    minLength={6}
                    maxLength={MAX_PASSWORD_LENGTH}
                    className={`w-full px-4 py-3 pr-12 bg-ink/[0.03] border rounded-xl text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/50 transition-colors ${errors.password ? 'border-red-400/50 focus:border-red-400' : 'border-rule'}`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? t('auth.password.hide') : t('auth.password.show')}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#5E584F] transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A8541F]"
                  >
                    {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-red-800 text-xs mt-1.5">{errors.password}</p>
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
                      minLength={6}
                      maxLength={MAX_PASSWORD_LENGTH}
                      className={`w-full px-4 py-3 pr-12 bg-ink/[0.03] border rounded-xl text-ink placeholder:text-[#5E584F] focus:outline-none focus:border-[#A8541F]/50 transition-colors ${errors.confirmPassword ? 'border-red-400/50 focus:border-red-400' : 'border-rule'}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      aria-label={showConfirmPassword ? t('auth.password.hide') : t('auth.password.show')}
                      aria-pressed={showConfirmPassword}
                      className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-lg text-[#5E584F] transition-colors hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A8541F]"
                    >
                      {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                    </button>
                  </div>
                  {errors.confirmPassword && (
                    <p className="text-red-800 text-xs mt-1.5">{errors.confirmPassword}</p>
                  )}
                </div>
              )}

              {mode === 'signup' && (
                <p className="text-xs text-ink/65 leading-relaxed">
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
                className="btn-lime w-full inline-flex items-center justify-center gap-2 disabled:opacity-50"
                disabled={isLoading || isRateLimited}
              >
                {isLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : isRateLimited ? (
                  t('auth.throttle.action', { seconds: rateLimitCountdown })
                ) : mode === 'login' ? (
                  t('auth.login.action')
                ) : (
                  t('auth.signup.action')
                )}
                <ArrowRight size={16} />
              </button>
            </motion.form>
          </AnimatePresence>
          )}

          {/* Toggle */}
          {!confirmationEmail && <div className="mt-6 pt-6 border-t border-rule text-center">
            <p className="text-sm text-[#5E584F]">
              {mode === 'login' ? t('auth.switch.tosignup.prompt') : t('auth.switch.tosignin.prompt')}{' '}
              <button
                onClick={toggleMode}
                className="text-[#8A4316] font-medium hover:underline"
              >
                {mode === 'login' ? t('auth.switch.tosignup.action') : t('auth.switch.tosignin.action')}
              </button>
            </p>
          </div>}
        </GlassCard>
      </motion.div>
    </div>
  );
}
