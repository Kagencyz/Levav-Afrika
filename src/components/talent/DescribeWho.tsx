// PDR-0072: the employer says who they need. AI turns it into a list they can correct, and the people below are
// compared with that list by code. No profile goes to AI.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Check, CircleHelp, Loader2, MapPin, X } from 'lucide-react';
import type { Needs } from '@api/lib/talentFit';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { AiLink } from '@/components/AiLink';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { fieldClass, label, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

const MIN = 20;

export function DescribeWho() {
  const status = trpc.talent.briefStatus.useQuery(undefined, { retry: false, staleTime: 60_000 });
  const [text, setText] = useState('');
  const [short, setShort] = useState(false);
  const [needs, setNeeds] = useState<Needs | null>(null);
  const read = trpc.talent.readBrief.useMutation({ onSuccess: (data) => change(data.needs) });
  const match = trpc.talent.matchBrief.useMutation();
  const ready = needs !== null && needs.titles.length + needs.needs.length > 0;
  const change = (next: Needs) => {
    setNeeds(next);
    if (next.titles.length + next.needs.length > 0) match.mutate(next); else match.reset();
  };
  if (!status.data?.available) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (read.isPending) return;
    const tooShort = text.trim().length < MIN;
    setShort(tooShort);
    if (!tooShort) { setNeeds(null); match.reset(); read.mutate({ text: text.trim() }); }
  };
  const again = () => { setNeeds(null); read.reset(); match.reset(); };
  const problem = read.error ? t(read.error.message === 'BRIEF_LIMIT' ? 'brief.limit' : read.error.message === 'BRIEF_BUSY' ? 'brief.busy' : 'brief.failed') : null;
  const group = (title: string, chips: ReactNode[]) => chips.length > 0 && (
    <div><h4 className="text-sm font-medium text-ink/75">{title}</h4><ul className="mt-2 flex flex-wrap gap-2">{chips}</ul></div>
  );
  const chip = (words: string, remove: () => void, main = false) => (
    <li key={words}>
      <button type="button" onClick={remove} aria-label={t('brief.check.remove', { words })} className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-rule bg-paper px-4 text-left text-sm text-ink ${main ? 'font-semibold' : ''} hover:border-[#A8541F]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]`}>
        <span className="min-w-0 break-words">{words}</span><X size={14} className="shrink-0 text-ink/65" aria-hidden="true" />
      </button>
    </li>
  );

  return (
    <section aria-labelledby="brief-title" className="mb-10">
      <div className="rounded-2xl border border-[#A8541F]/30 bg-white p-5 sm:p-7">
        <h2 id="brief-title" className="font-display text-2xl text-ink sm:text-3xl">{t('brief.title')}</h2>
        {!needs ? (
          <form onSubmit={submit} noValidate>
            <p className="mt-2 max-w-2xl text-ink/80">{t('brief.body')}</p>
            <label htmlFor="brief-text" className="mt-5 block text-sm font-medium text-ink">{t('brief.label')}</label>
            <textarea id="brief-text" rows={4} maxLength={1500} value={text} onChange={(event) => { setText(event.target.value); setShort(false); }} placeholder={t('brief.placeholder')} aria-invalid={short} aria-describedby={short ? 'brief-short' : undefined} className={`${fieldClass} mt-2 min-h-32 py-3`} />
            {short && <p id="brief-short" role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{t('brief.short')}</p>}
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
              <button type="submit" aria-disabled={read.isPending} className={`${primaryButton} w-full sm:w-auto`}>
                {read.isPending && <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{t(read.isPending ? 'brief.reading' : 'brief.start')}
              </button>
              <span className="text-sm"><AiLink /></span>
            </div>
            <div role="status">{problem && <p className="mt-3 text-sm font-medium text-[#8A4316]">{problem}</p>}</div>
          </form>
        ) : (
          <div className="mt-3 space-y-4">
            {ready ? (
              <>
                <div><h3 className="font-medium text-ink">{t('brief.check.title')}</h3><p className="text-sm text-ink/75">{t('brief.check.body')}</p></div>
                {group(t('brief.check.work'), [
                  ...needs.titles.map((one) => chip(one, () => change({ ...needs, titles: needs.titles.filter((other) => other !== one) }))),
                  ...(needs.years ? [chip(needs.years === 1 ? t('brief.check.years.one') : t('brief.check.years', { count: needs.years }), () => change({ ...needs, years: null }))] : []),
                  ...(needs.level ? [chip(label('jobs.seniority', needs.level), () => change({ ...needs, level: null }))] : []),
                  ...(needs.province ? [chip(needs.province, () => change({ ...needs, province: null }))] : []),
                ])}
                {([true, false] as const).map((must) => {
                  const list = needs.needs.filter((one) => one.must === must);
                  const edit = (one: Needs['needs'][number], next: Needs['needs'][number] | null) => change({ ...needs, needs: needs.needs.flatMap((other) => (other !== one ? [other] : next ? [next] : [])) });
                  return list.length > 0 && (
                    <div key={String(must)}>
                      <h4 className="text-sm font-medium text-ink/75">{t(must ? 'brief.check.must' : 'brief.check.helpful')}</h4>
                      <ul className="mt-2 space-y-3">
                        {list.map((one) => (
                          <li key={one.words}>
                            <ul className="flex flex-wrap items-center gap-2">
                              {chip(one.words, () => edit(one, null), true)}
                              {one.also.length > 0 && <li className="text-sm text-ink/70">{t('brief.check.also')}</li>}
                              {one.also.map((other) => chip(other, () => edit(one, { ...one, also: one.also.filter((word) => word !== other) })))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </>
            ) : <p role="status" className="text-ink/80">{t('brief.empty')}</p>}
            {(read.data?.leftOut.length ?? 0) > 0 && <p className="text-sm font-medium text-[#8A4316]">{t('brief.leftOut', { words: read.data!.leftOut.map((one) => `“${one}”`).join(', ') })}</p>}
            {(read.data?.unused.length ?? 0) > 0 && <p className="text-sm text-ink/80">{t('brief.unused', { words: read.data!.unused.map((one) => `“${one}”`).join(', ') })}</p>}
            <button type="button" className={secondaryButton} onClick={again}>{t('brief.again')}</button>
          </div>
        )}
      </div>

      {ready && (
        <div className="mt-6">
          <p role="status" className="text-ink">
            {match.isPending ? <span className="inline-flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />{t('global.state.loading')}</span>
              : match.isError ? t('brief.failed')
              : match.data && match.data.total > 0 ? <>{match.data.total === 1 ? t('brief.found.one') : t('brief.found', { count: match.data.total })}{match.data.total > match.data.people.length && ` ${t('brief.found.more', { count: match.data.people.length })}`}</> : null}
          </p>
          {!match.isPending && match.data?.total === 0 && (
            <div className="rounded-2xl border border-rule p-5 sm:p-6">
              <h3 className="font-display text-xl text-ink">{t('brief.none.title')}</h3>
              <p className="mt-2 max-w-2xl text-ink/80">{t('brief.none.body')}</p>
              <Link to="/employer/jobs" className={`${secondaryButton} mt-4`}>{t('brief.none.post')}</Link>
            </div>
          )}
          <ul className="mt-4 space-y-3">
            {!match.isPending && match.data?.people.map((person) => (
              <li key={person.id}>
                <Link to={`/talent/${person.id}`} className="block rounded-2xl border border-rule bg-white p-5 transition-colors hover:border-[#A8541F]/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F]">
                  <div className="flex items-start gap-3">
                    <PersonPhoto name={person.name} photoUrl={person.photoUrl} />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-display text-lg text-ink">{person.name}</p>
                      {person.headline && <p className="text-sm text-ink/80">{person.headline}</p>}
                      <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink/70">
                        <strong className={person.fit === 'strong' ? 'font-semibold text-[#0E5A47]' : 'font-semibold text-[#8A4316]'}>{t(person.fit === 'strong' ? 'brief.fit.strong' : 'brief.fit.possible')}</strong>
                        {person.province && <span className="inline-flex items-center gap-1"><MapPin size={13} aria-hidden="true" />{person.elsewhere ? t('brief.elsewhere', { place: person.elsewhere }) : [person.town, person.province].filter(Boolean).join(', ')}</span>}
                        {person.availability && <span>{label('talent.availability', person.availability)}</span>}
                      </p>
                    </div>
                  </div>
                  <ul className="mt-4 space-y-1.5 text-sm text-ink">
                    {person.met.map((one) => <li key={one.need} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-[#0E5A47]" aria-hidden="true" /><span className="min-w-0 break-words">{t('brief.met', one)}</span></li>)}
                    {person.years !== null && (
                      <li className="flex gap-2">
                        {person.years >= (needs?.years ?? 0) ? <Check size={16} className="mt-0.5 shrink-0 text-[#0E5A47]" aria-hidden="true" /> : <CircleHelp size={16} className="mt-0.5 shrink-0 text-[#8A4316]" aria-hidden="true" />}
                        {person.years === 0 ? t('brief.years.none') : person.years === 1 ? t('brief.years.one') : t('brief.years', { count: person.years })}
                      </li>
                    )}
                    {person.unsure.map((one) => <li key={one.need} className="flex gap-2"><CircleHelp size={16} className="mt-0.5 shrink-0 text-[#8A4316]" aria-hidden="true" /><span className="min-w-0 break-words">{t('brief.unsure', one)}</span></li>)}
                    {person.otherLevel && <li className="flex gap-2 text-ink/75"><CircleHelp size={16} className="mt-0.5 shrink-0 text-[#8A4316]" aria-hidden="true" />{t('brief.level', { level: label('jobs.seniority', person.otherLevel) })}</li>}
                    {person.missing.length > 0 && <li className="flex gap-2 text-ink/75"><CircleHelp size={16} className="mt-0.5 shrink-0 text-[#8A4316]" aria-hidden="true" /><span className="min-w-0 break-words">{t('brief.missing', { words: person.missing.join(', ') })}</span></li>}
                  </ul>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
      <h2 className="mt-10 font-display text-xl text-ink">{t('brief.everyone')}</h2>
    </section>
  );
}
