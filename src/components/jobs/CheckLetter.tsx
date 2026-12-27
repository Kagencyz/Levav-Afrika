// PDR-0053: reads a letter beside the member's CV and the job, and says what an employer would doubt. It changes nothing.
import { useMemo, useRef, useState } from 'react';
import { Loader2, ScanSearch } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AiLink } from '@/components/AiLink';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { Concerns } from '@/components/cv/Concerns';
import { secondaryButton } from '@/components/jobs/jobUi';
import { checkRules } from '@/lib/cvCheck';

const LETTER_MIN = 80;
const KNOWN = ['LETTER_AI_FORBIDDEN', 'LETTER_LIMIT', 'CHECK_FAILED'];

export function CheckLetter({ jobId, typed, letter }: { jobId?: string; typed?: { role: string; employer: string }; letter: string }) {
  const status = trpc.letters.polishStatus.useQuery(undefined, { staleTime: 10 * 60_000, retry: false });
  const profile = trpc.talent.getOwnProfile.useQuery(undefined, { retry: false });
  const [tooShort, setTooShort] = useState(false);
  const result = useRef<HTMLParagraphElement>(null);
  const check = trpc.letters.check.useMutation({ onSuccess: () => { requestAnimationFrame(() => result.current?.focus()); } });
  const own = profile.data;
  const rules = useMemo(() => (own ? checkRules({ experience: own.experience, education: own.education }, letter) : []), [own, letter]);
  const short = letter.trim().length < LETTER_MIN;
  // After an edit the last reading may no longer be true of the letter.
  const current = check.data && check.variables?.letter === letter.trim() ? check.data : null;
  const quoted = current?.concerns ?? [];
  const code = check.error?.message ?? '';
  const run = () => {
    if (check.isPending) return;
    setTooShort(short);
    if (short) check.reset();
    else if (jobId) check.mutate({ jobId, letter: letter.trim() });
    else if (typed) check.mutate({ typed, letter: letter.trim() });
  };
  return (
    <div className="mt-5">
      {status.data?.available && (
        <>
          <button type="button" className={secondaryButton} aria-disabled={check.isPending} aria-describedby="letter-check-note" onClick={run}>
            {check.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <ScanSearch size={16} aria-hidden="true" />} {t(check.isPending ? 'check.letter.working' : 'check.letter')}
          </button>
          <p id="letter-check-note" className="mt-2 text-sm text-ink/75">{t('check.letter.note')} <AiLink /></p>
        </>
      )}
      <p role="status" className="sr-only">{check.isPending ? t('check.letter.working') : ''}</p>
      {tooShort && short && <p role="alert" className="mt-1 text-sm font-medium text-[#8A4316]">{t('letter.error.short')}</p>}
      {isAgeRequired(check.error) ? <AgeConfirmation onConfirmed={() => check.reset()} /> : check.error && <p role="alert" className="mt-1 text-sm font-medium text-[#8A4316]">{t(KNOWN.includes(code) && code !== 'CHECK_FAILED' ? `letter.error.${code}` as CopyKey : 'check.letter.failed')}</p>}
      {current && <p ref={result} tabIndex={-1} className="mt-3 font-semibold text-ink focus:outline-none">{t(quoted.length + current.questions.length + rules.length > 0 ? 'check.letter.done' : 'check.letter.clear')}</p>}
      {check.data && !current && !check.isPending && <p role="status" className="mt-3 text-sm font-medium text-[#8A4316]">{t('check.letter.changed')}</p>}
      <Concerns rules={rules} concerns={quoted} />
      {current && current.questions.length > 0 && (
        <div className="mt-3 rounded-2xl bg-[#DFA244]/25 p-5">
          <h3 className="font-display text-lg font-semibold text-ink">{t('check.letter.questions')}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-ink">{current.questions.map((question) => <li key={question}>{question}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
