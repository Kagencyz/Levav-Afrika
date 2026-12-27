import { useEffect, useRef, type ReactNode } from 'react';
import { t, type CopyKey } from '@/copy';
import { fieldClass } from '@/components/jobs/jobUi';

export const FREQUENCIES = ['daily', 'weekly', 'monthly'] as const;
export type Frequency = (typeof FREQUENCIES)[number];
export const selectClass = `${fieldClass} min-h-12`;

const KNOWN = ['ALERT_BUSY', 'ALERT_FAILED', 'ALERT_TOO_MANY', 'ALERT_TOO_FAST', 'ALERT_UNAVAILABLE'];
export const alertError = (error: { message?: string } | null): string =>
  t((error?.message && KNOWN.includes(error.message) ? `jobAlerts.error.${error.message}` : 'jobAlerts.error.generic') as CopyKey);

export function FrequencyChoice({ value, onChange }: { value: Frequency; onChange: (value: Frequency) => void }) {
  return (
    <fieldset>
      <legend className="mb-2 font-medium">{t('jobAlerts.frequency')}</legend>
      <div className="grid grid-cols-3 gap-2 sm:max-w-md">
        {FREQUENCIES.map((item) => (
          <label key={item} className="flex min-h-12 cursor-pointer items-center justify-center rounded-xl border border-rule px-2 text-center font-medium transition-colors hover:border-ink/40 has-[:checked]:border-malachite has-[:checked]:bg-malachite has-[:checked]:text-paper has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-copper">
            <input type="radio" name="frequency" value={item} checked={value === item} onChange={() => onChange(item)} className="sr-only" />
            {t(`jobAlerts.frequency.${item}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** What happened, announced and in focus, with what to do next. */
export function AlertPanel({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [title]);
  return (
    <section role="status" className="rounded-[1.75rem] bg-white p-6 sm:p-10">
      <h1 tabIndex={-1} ref={heading} className="font-display text-3xl font-semibold leading-[1.05] tracking-[-0.03em] outline-none sm:text-5xl">{title}</h1>
      <p className="mt-4 max-w-xl text-lg leading-relaxed text-ink-muted">{body}</p>
      {children && <div className="mt-7 flex flex-wrap gap-3">{children}</div>}
    </section>
  );
}
