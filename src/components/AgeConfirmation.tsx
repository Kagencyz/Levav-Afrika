import { useId, useState } from 'react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { primaryButton } from '@/components/jobs/jobUi';

export const AGE_CONFIRMATION_REQUIRED = 'AGE_CONFIRMATION_REQUIRED';

/** True when the server refused an action because the member has not confirmed they are 18+. */
export function isAgeRequired(error: unknown): boolean {
  return (error as { message?: string } | null)?.message === AGE_CONFIRMATION_REQUIRED;
}

/** The 18+ checkbox, used during onboarding and in front of gated actions. */
export function AgeCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 text-sm text-ink/80">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer accent-[#A8541F] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]"
      />
      <span>{t('age.checkbox')}</span>
    </label>
  );
}

/**
 * Prompt shown when a gated action was refused. Confirming records the member's age once,
 * then `onConfirmed` lets the screen clear the refusal so the member can try again.
 */
export function AgeConfirmation({ onConfirmed }: { onConfirmed: () => void }) {
  const titleId = useId();
  const [checked, setChecked] = useState(false);
  const confirm = trpc.onboarding.confirmAge.useMutation({ onSuccess: () => onConfirmed() });

  // Not a <form>: this sits inside the screens' own forms, and a nested form would submit the outer one.
  const confirmAge = () => {
    if (checked && !confirm.isPending) confirm.mutate();
  };

  return (
    <section aria-labelledby={titleId} className="mt-4 rounded-xl border border-rule bg-ink/[0.03] p-4">
      <h3 id={titleId} className="text-base font-semibold text-ink">{t('age.title')}</h3>
      <p className="mt-1 text-sm text-ink/70">{t('age.body')}</p>
      <div className="mt-4 flex flex-col gap-4">
        <AgeCheckbox checked={checked} onChange={setChecked} />
        {confirm.isError && <p role="alert" className="text-sm text-red-800">{t('age.error')}</p>}
        <button type="button" onClick={confirmAge} className={`${primaryButton} w-full sm:w-auto disabled:bg-rule disabled:text-ink/70 disabled:shadow-none`} disabled={!checked || confirm.isPending}>
          {t('age.confirm')}
        </button>
      </div>
    </section>
  );
}
