// PDR-0056: one letter about the member, written once. Levav fits it to each job.
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { draftCoverLetter, hasOwnGreetingOrEnding, mainLetterStart, type LetterProfile } from '@/lib/coverLetter';
import { errorMessage, fieldClass, primaryButton } from '@/components/jobs/jobUi';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

const MIN = 80;
const MAX = 3000;

export function MainLetter({ profile }: { profile: LetterProfile }) {
  const utils = trpc.useUtils();
  const has = Boolean(profile.mainLetter);
  const [text, setText] = useState(() => profile.mainLetter ?? mainLetterStart(profile).slice(0, MAX));
  const [short, setShort] = useState(false);
  const [done, setDone] = useState<'saved' | 'removed' | null>(null);
  const save = trpc.talent.saveMainLetter.useMutation({ onSuccess: () => utils.talent.getOwnProfile.invalidate() });

  const store = (value: string) => {
    if (save.isPending) return;
    setDone(null);
    if (value && value.length < MIN) { setShort(true); document.getElementById('main-letter')?.focus(); return; }
    save.mutate({ text: value }, {
      onSuccess: () => {
        setDone(value ? 'saved' : 'removed');
        if (!value) setText(mainLetterStart({ ...profile, mainLetter: null }).slice(0, MAX));
      },
    });
  };
  const example = draftCoverLetter({ ...profile, mainLetter: text }, { role: `[${t('letter.main.example.role')}]`, employer: `[${t('letter.main.example.employer')}]` });

  return (
    <section aria-labelledby="main-letter-title" className="mt-8">
      <h2 id="main-letter-title" className="font-display text-2xl text-ink">{t('letter.main.title')}</h2>
      <p className="mt-2 max-w-xl leading-relaxed text-ink/80">{t('letter.main.body')}</p>
      {!has && mainLetterStart(profile) && <p className="mt-3 max-w-xl text-sm text-ink/75">{t('letter.main.start')}</p>}
      <label htmlFor="main-letter" className="mt-5 block font-medium text-ink">{t('letter.main.label')}</label>
      <p id="main-letter-hint" className="mt-1 text-sm text-ink/75">{t('letter.main.hint')}</p>
      <textarea
        id="main-letter"
        rows={12}
        maxLength={MAX}
        aria-describedby={short ? 'main-letter-hint main-letter-short' : 'main-letter-hint'}
        aria-invalid={short || undefined}
        className={`${fieldClass} mt-2 leading-relaxed`}
        value={text}
        onChange={(event) => { setText(event.target.value); setShort(false); setDone(null); }}
      />
      {hasOwnGreetingOrEnding(text) && <p role="status" className="mt-2 text-sm font-medium text-[#8A4316]">{t('letter.main.greeting')}</p>}
      {short && <p id="main-letter-short" role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{t('letter.main.short')}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button type="button" className={primaryButton} aria-disabled={save.isPending} onClick={() => store(text.trim())}>
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('letter.main.save')}
        </button>
        {has && <button type="button" className="min-h-11 text-sm text-ink/75 underline underline-offset-4 hover:text-ink" onClick={() => store('')}>{t('letter.main.remove')}</button>}
      </div>
      <p role="status" className={done ? 'mt-3 font-medium text-malachite' : 'sr-only'}>{done ? t(`letter.main.${done}`) : ''}</p>
      {isAgeRequired(save.error) ? <div className="mt-4"><AgeConfirmation onConfirmed={() => save.reset()} /></div> : save.error && <p role="alert" className="mt-3 text-sm font-medium text-[#8A4316]">{errorMessage(save.error)}</p>}
      <details className="mt-6 border-y border-rule py-2">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink">{t('letter.main.example')}</summary>
        <p className="whitespace-pre-line pb-4 leading-relaxed text-ink/80 [overflow-wrap:anywhere]">{example}</p>
      </details>
    </section>
  );
}
