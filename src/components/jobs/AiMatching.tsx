// PDR-0071: the member decides whether AI reads their work beside open jobs. Once they have, new jobs are read when
// they open the page. Matches on words keep working whatever happens here.
import { useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { AiLink } from '@/components/AiLink';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { primaryButton, secondaryButton } from '@/components/jobs/jobUi';

export function AiMatching() {
  const utils = trpc.useUtils();
  const status = trpc.jobs.aiMatchStatus.useQuery(undefined, { retry: 1, staleTime: 60_000 });
  const refresh = () => Promise.all([utils.jobs.aiMatchStatus.invalidate(), utils.jobs.myMatches.invalidate(), utils.alerts.invalidate()]);
  const read = trpc.jobs.aiMatchRead.useMutation({ onSuccess: refresh });
  const choose = trpc.jobs.aiMatchChoose.useMutation({ onSuccess: refresh });

  // A long list takes more than one read. Three in a visit is enough for any list today, and stops a loop.
  const runs = useRef(0);
  const waiting = status.data?.on ? status.data.unread : 0;
  const { mutate } = read;
  useEffect(() => {
    if (waiting === 0 || runs.current >= 3) return;
    runs.current += 1;
    mutate();
  }, [waiting, mutate]);

  // Someone who turned it on can always turn it off, even while it is not available.
  if (!status.data || (!status.data.available && !status.data.on)) return null;
  const error = read.error ?? choose.error;
  const again = () => { if (!read.isPending) read.mutate(); };

  if (!status.data.on) {
    return (
      <section aria-labelledby="ai-match" className="mt-8 rounded-2xl border border-[#A8541F]/30 bg-white p-5 sm:p-6">
        <h2 id="ai-match" className="font-display text-2xl text-ink">{t('matches.ai.title')}</h2>
        <p className="mt-2 leading-relaxed text-ink/85">{t('matches.ai.body')}</p>
        <button type="button" aria-describedby="ai-match-more" aria-disabled={choose.isPending} className={`${primaryButton} mt-5 w-full sm:w-auto`} onClick={() => !choose.isPending && choose.mutate({ on: true, terms: 1 })}>{t('matches.ai.start')}</button>
        {/* What is sent to the AI service is on that page, one tap away (owner, 1 Jan 2027). */}
        <p id="ai-match-more" className="mt-4 text-sm text-ink/75"><AiLink /></p>
        {isAgeRequired(choose.error) ? <AgeConfirmation onConfirmed={() => choose.reset()} /> : choose.error && <p role="alert" className="mt-3 text-sm font-medium text-[#8A4316]">{t('matches.ai.failed')}</p>}
      </section>
    );
  }
  return (
    <div className="mt-6 text-sm text-ink/75">
      <p role="status">
        {read.isPending
          ? <span className="inline-flex items-start gap-2 text-base text-ink"><Loader2 className="mt-1 h-4 w-4 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />{waiting === 1 ? t('matches.ai.reading.one') : t('matches.ai.reading', { count: waiting })}</span>
          : t(status.data.available ? 'matches.ai.on' : 'matches.ai.paused')}
      </p>
      {error && !read.isPending && (isAgeRequired(error) ? <AgeConfirmation onConfirmed={() => { choose.reset(); read.reset(); again(); }} /> : <p role="alert" className="mt-2 font-medium text-[#8A4316]">{t(error.message === 'MATCH_LIMIT' ? 'matches.ai.limit' : error.message === 'MATCH_BUSY' ? 'matches.ai.busy' : 'matches.ai.failed')}</p>)}
      {!read.isPending && (
        <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2">
          {waiting > 0 && error?.message !== 'MATCH_LIMIT' && <button type="button" className={secondaryButton} onClick={again}>{error ? t('matches.ai.retry') : waiting === 1 ? t('matches.ai.more.one') : t('matches.ai.more', { count: waiting })}</button>}
          <button type="button" className="min-h-11 underline underline-offset-4 hover:text-ink" onClick={() => !choose.isPending && choose.mutate({ on: false })}>{t('matches.ai.stop')}</button>
        </div>
      )}
    </div>
  );
}
