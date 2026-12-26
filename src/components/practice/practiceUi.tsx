// Pieces shared by the Levav 28 page and the sign-up step that starts a week.
import type { ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import type { inferRouterInputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { t, type CopyKey } from '@/copy';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

export type Provider = NonNullable<inferRouterInputs<AppRouter>['levav28']['setUp']['provider']>;
export type Seniority = NonNullable<inferRouterInputs<AppRouter>['levav28']['setUp']['seniority']>;

export const WORK_MIN = 3;
export const SENIORITIES: { value: Seniority; label: CopyKey }[] = [
  { value: 'starting', label: 'practice.seniority.starting' },
  { value: 'doing', label: 'practice.seniority.doing' },
  { value: 'supervising', label: 'practice.seniority.supervising' },
  { value: 'heading', label: 'practice.seniority.heading' },
];

/** Only approved copy reaches the person, never a server's raw message. */
export function practiceErrorText(error: { message: string }, stage: 'setUp' | 'day'): string {
  switch (error.message) {
    case 'LEVAV28_ROLE_UNCLEAR': return t('practice.error.unclear');
    case 'LEVAV28_WORK_REQUIRED': return t('practice.error.work');
    case 'LEVAV28_PROFILE_CHANGED': return t('practice.error.profileChanged');
    case 'LEVAV28_PROVIDER_CHANGED': return t('practice.error.providerChanged');
    case 'LEVAV28_LIMIT': return stage === 'day' ? t('practice.error.limit.day') : t('practice.error.limit');
    case 'LEVAV28_WEEK_LIMIT': return t('practice.error.weekLimit');
    case 'LEVAV28_NOT_WRITTEN':
    case 'AI_UNAVAILABLE': return stage === 'day' ? t('practice.error.notWritten.day') : t('practice.error.notWritten');
    default: return t('global.error.generic.title');
  }
}

export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return <p id={id} role="alert" className="mt-2 text-sm text-red-800">{children}</p>;
}

export function Failure({ error, stage, onRetry }: { error: { message: string } | null; stage: 'setUp' | 'day'; onRetry: () => void }) {
  if (!error) return null;
  if (isAgeRequired(error)) return <AgeConfirmation onConfirmed={onRetry} />;
  return <Problem>{practiceErrorText(error, stage)}</Problem>;
}

/** What the person typed about their work, kept for this visit so a failure never makes them type it twice. */
const DRAFT = 'levav28.draft';
export interface WorkDraft { work: string; goal: string; seniority: Seniority | null }
export function readDraft(): WorkDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT) ?? '{}') as Partial<WorkDraft>;
    return { work: String(saved.work ?? ''), goal: String(saved.goal ?? ''), seniority: SENIORITIES.find((s) => s.value === saved.seniority)?.value ?? null };
  } catch { return { work: '', goal: '', seniority: null }; }
}
/** Null forgets it, once a week has been written from it. */
export function saveDraft(draft: WorkDraft | null) {
  try { if (draft) sessionStorage.setItem(DRAFT, JSON.stringify(draft)); else sessionStorage.removeItem(DRAFT); } catch { /* Storage can be blocked; the form still works. */ }
}

/** A visible, spoken wait. AI writing can take most of a minute, so it says so. */
export function Waiting({ show, children }: { show: boolean; children: ReactNode }) {
  return (
    <p role="status" className="mt-4 text-sm text-ink/75">
      {show && <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{children}</span>}
    </p>
  );
}

export function Radios<T extends string>({ name, legend, options, value, onChange, error }: {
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

export function SeniorityRadios({ value, onChange, missing }: { value: Seniority | null; onChange: (value: Seniority) => void; missing: boolean }) {
  return (
    <Radios
      name="seniority" legend={t('practice.form.seniority')} value={value} onChange={onChange}
      options={SENIORITIES.map((s) => ({ value: s.value, label: t(s.label) }))}
      error={missing ? t('practice.error.seniority') : null}
    />
  );
}

/** What is sent, to whom, and the person's agreement. Its meaning is versioned as LEVAV28_CONSENT_VERSION. */
export function Consent({ provider, checked, onChange, error }: { provider: Provider; checked: boolean; onChange: (value: boolean) => void; error: string | null }) {
  return (
    <div>
      <p id="practice-privacy" className="text-sm leading-relaxed text-ink/75">{t(provider === 'anthropic' ? 'practice.privacy.claude' : 'practice.privacy')}</p>
      <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-base text-ink">
        <input
          id="practice-consent" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'practice-privacy practice-consent-error' : 'practice-privacy'}
          className="mt-1 h-5 w-5 shrink-0 accent-[#A8541F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]"
        />
        <span>{t('practice.consent')}</span>
      </label>
      {error && <Problem id="practice-consent-error">{error}</Problem>}
    </div>
  );
}
