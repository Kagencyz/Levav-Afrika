// PDR-0053: Claude suggests better wording, the member decides on each part, and nothing changes until they do.
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AiLink } from '@/components/AiLink';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { Concerns, withoutRepeatsOf } from '@/components/cv/Concerns';
import type { RuleFinding } from '@/lib/cvCheck';
import { errorMessage, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Part = { key: string; part: 'headline' | 'summary'; label: string; before: string | null; after: string } | { key: string; part: 'job'; id: string; label: string; before: string | null; after: string };
const KNOWN = ['CV_TOO_THIN', 'CV_LIMIT', 'CV_FAILED', 'CV_CHANGED', 'AI_UNAVAILABLE'];
const say = (error: { message?: string }) => (KNOWN.includes(error.message ?? '') ? t(`improve.error.${error.message}` as CopyKey) : errorMessage(error));

function Suggestion({ item, onDone }: { item: Part; onDone: () => void }) {
  const utils = trpc.useUtils();
  const [text, setText] = useState(item.after);
  const accept = trpc.cv.accept.useMutation({ onSuccess: () => { void utils.talent.getOwnProfile.invalidate(); onDone(); } });
  const save = () => {
    if (accept.isPending || !text.trim()) return;
    accept.mutate(item.part === 'job' ? { part: 'job', id: item.id, before: item.before, after: text } : { part: item.part, before: item.before, after: text });
  };
  const id = `improve-${item.key}`;
  return (
    <li className="border-t border-rule py-6">
      <h3 className="break-words font-display text-lg font-semibold text-ink">{item.label}</h3>
      <p className="mt-3 text-sm font-medium text-ink/75">{t('improve.now')}</p>
      <p className="mt-1 whitespace-pre-line break-words leading-relaxed text-ink/75">{item.before || t('improve.empty')}</p>
      <label htmlFor={id} className="mt-4 block text-sm font-semibold text-malachite">{t('improve.suggested')}</label>
      <textarea id={id} rows={item.part === 'headline' ? 2 : Math.min(12, Math.max(4, Math.ceil(text.length / 60) + 1))} maxLength={item.part === 'headline' ? 160 : item.part === 'job' ? 2000 : 4000} className={`${fieldClass} mt-1 leading-relaxed`} value={text} onChange={(event) => setText(item.part === 'headline' ? event.target.value.replace(/\s*\n\s*/g, ' ') : event.target.value)} />
      {isAgeRequired(accept.error) ? <AgeConfirmation onConfirmed={() => accept.reset()} /> : accept.error && <p role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{say(accept.error)}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={primaryButton} aria-disabled={accept.isPending || !text.trim()} onClick={save}>
          {accept.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Check size={16} aria-hidden="true" />} {t('improve.use')}<span className="sr-only">: {item.label}</span>
        </button>
        <button type="button" className={secondaryButton} disabled={accept.isPending} onClick={onDone}>{t('improve.keep')}<span className="sr-only">: {item.label}</span></button>
      </div>
    </li>
  );
}

export function ImproveCv({ rules }: { rules: RuleFinding[] }) {
  const status = trpc.cv.improveStatus.useQuery(undefined, { staleTime: 10 * 60_000, retry: false });
  const [settled, setSettled] = useState<string[]>([]);
  const heading = useRef<HTMLHeadingElement>(null);
  const improve = trpc.cv.improve.useMutation({ onMutate: () => setSettled([]) });
  const found = improve.data;
  useEffect(() => { if (found) heading.current?.focus(); }, [found]);
  if (!status.data?.available) return rules.length > 0 ? <section aria-label={t('check.title')} className="mt-10"><Concerns rules={rules} /></section> : null;
  const concerns = withoutRepeatsOf(rules, found?.concerns ?? []);
  const points = rules.length + concerns.length + (found?.questions.length ?? 0);

  const parts: Part[] = found ? [
    ...(found.headline ? [{ key: 'headline', part: 'headline' as const, label: t('improve.part.headline'), ...found.headline }] : []),
    ...(found.summary ? [{ key: 'summary', part: 'summary' as const, label: t('improve.part.summary'), ...found.summary }] : []),
    ...found.jobs.map((job) => ({ key: job.id, part: 'job' as const, id: job.id, label: `${job.title} · ${job.organisation}`, before: job.before, after: job.after })),
  ] : [];
  const open = parts.filter((part) => !settled.includes(part.key));

  return (
    <section aria-labelledby="improve-title" className="mt-10 rounded-[1.75rem] border border-rule bg-white/60 p-5 sm:p-8">
      <h2 id="improve-title" ref={heading} tabIndex={-1} className="font-display text-2xl font-semibold tracking-[-0.03em] text-ink focus:outline-none sm:text-3xl">
        {!found ? t('improve.title') : open.length > 0 ? t(open.length === 1 ? 'improve.found.one' : 'improve.found', { count: open.length }) : t(points > 0 ? 'improve.points' : parts.length > 0 ? 'improve.finished' : 'improve.nothing')}
      </h2>
      {!found && <p className="mt-2 max-w-xl leading-relaxed text-ink/80">{t('improve.body')}</p>}
      <Concerns rules={rules} concerns={concerns} />
      {found && open.length > 0 && <p className="mt-2 max-w-xl leading-relaxed text-ink/80">{t('improve.check')}</p>}
      {found && found.questions.length > 0 && (
        <div className="mt-5 rounded-2xl bg-[#DFA244]/25 p-5">
          <h3 className="font-display text-lg font-semibold text-ink">{t('improve.questions')}</h3>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 leading-relaxed text-ink">{found.questions.map((question) => <li key={question}>{question}</li>)}</ul>
          <Link to="/profile/create" className="mt-2 inline-flex min-h-11 items-center font-semibold text-[#7A3A12] underline underline-offset-4">{t('improve.questions.action')}</Link>
        </div>
      )}
      {open.length > 0 && <ul className="mt-5 border-b border-rule">{open.map((item) => <Suggestion key={item.key} item={item} onDone={() => { setSettled((now) => [...now, item.key]); heading.current?.focus(); }} />)}</ul>}

      {open.length === 0 && (
        <button type="button" className={`${found ? secondaryButton : primaryButton} mt-5`} aria-disabled={improve.isPending} aria-describedby="improve-note" onClick={() => !improve.isPending && improve.mutate()}>
          {improve.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Sparkles size={16} aria-hidden="true" />} {t(improve.isPending ? 'improve.working' : found ? 'improve.again' : 'improve.action')}
        </button>
      )}
      {isAgeRequired(improve.error) ? <AgeConfirmation onConfirmed={() => improve.reset()} /> : improve.error && <p role="alert" className="mt-3 font-medium text-[#8A4316]">{say(improve.error)}</p>}
      <p id="improve-note" className="mt-4 max-w-xl text-sm text-ink/75">{t('improve.note')} <AiLink /></p>
    </section>
  );
}
