import { useRef, useState } from 'react';
import { Loader2, Sparkles, Undo2 } from 'lucide-react';
import { EDITED } from '@/lib/newVersion';
import { trpc } from '@/providers/trpc';
import { AiLink } from '@/components/AiLink';
import { t, type CopyKey } from '@/copy';
import { secondaryButton } from '@/components/jobs/jobUi';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

const LETTER_MIN = 80;
const KNOWN = ['LETTER_AI_FORBIDDEN', 'LETTER_LIMIT', 'LETTER_NOT_FAITHFUL', 'LETTER_FAILED'];

/** Improves the wording of the letter in the box. The member sees the result, can undo it, and sends it themselves. */
export function PolishLetter({ jobId, typed, letter, onChange }: { jobId?: string; /** A job from outside Levav. */ typed?: { role: string; employer: string }; letter: string; onChange: (letter: string) => void }) {
  const status = trpc.letters.polishStatus.useQuery(undefined, { staleTime: 10 * 60_000, retry: false });
  const [before, setBefore] = useState<string | null>(null);
  const [tooShort, setTooShort] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const polish = trpc.letters.polish.useMutation({ onMutate: () => setBefore(null), onSuccess: (data, sent) => { setBefore(sent.letter); onChange(data.letter); document.dispatchEvent(new Event(EDITED)); } });
  if (!status.data?.available) return null;
  const code = polish.error?.message ?? '';
  const short = letter.trim().length < LETTER_MIN;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <button ref={button} type="button" className={secondaryButton} aria-disabled={polish.isPending} aria-describedby="polish-note" onClick={() => { if (polish.isPending) return; setTooShort(short); if (short) polish.reset(); else if (jobId) polish.mutate({ jobId, letter: letter.trim() }); else if (typed) polish.mutate({ typed, letter: letter.trim() }); }}>
          {polish.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} {polish.isPending ? t('letter.polish.working') : t('letter.polish')}
        </button>
        {before !== null && <button type="button" className={secondaryButton} onClick={() => { onChange(before); setBefore(null); button.current?.focus(); }}><Undo2 size={16} aria-hidden="true" /> {t('letter.polish.undo')}</button>}
      </div>
      <p id="polish-note" className="mt-2 text-sm text-ink/75">{t('letter.polish.note')} <AiLink /></p>
      <p role="status" className="text-sm font-medium text-malachite">{before !== null ? t('letter.polish.done') : ''}</p>
      {tooShort && short && <p role="alert" className="mt-1 text-sm font-medium text-[#8A4316]">{t('letter.error.short')}</p>}
      {isAgeRequired(polish.error) ? <AgeConfirmation onConfirmed={() => polish.reset()} /> : polish.error && <p role="alert" className="mt-1 text-sm font-medium text-[#8A4316]">{t((KNOWN.includes(code) ? `letter.error.${code}` : 'letter.error.LETTER_FAILED') as CopyKey)}</p>}
    </div>
  );
}
