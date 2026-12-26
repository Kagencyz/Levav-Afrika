import { useState } from 'react';
import { Copy, Loader2, Share2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { shareable, shareText } from '@/lib/shareKit';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

const LISTS = [
  { audience: 'internships', filter: { employmentTypes: ['internship'] }, link: '/opportunities?type=internship' },
  { audience: 'entry', filter: { seniorities: ['entry'] }, link: '/opportunities?level=entry' },
  { audience: 'all', filter: {}, link: '/opportunities' },
] as const;

function ShareList({ list }: { list: (typeof LISTS)[number] }) {
  const { audience, link } = list;
  const search = trpc.jobs.search.useQuery({ ...(list.filter as object), sort: 'newest', page: 1 });
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const jobs = shareable(search.data?.items ?? []);
  const text = edited ?? shareText(jobs, audience, window.location.origin, link);
  return (
    <section aria-labelledby={`share-${audience}`} className="border-t border-ink pt-5">
      <h2 id={`share-${audience}`} className="font-display text-xl text-ink">{t(`share.title.${audience}`)}</h2>
      {search.isPending ? (
        <Loader2 className="mt-4 h-5 w-5 animate-spin text-[#8A4316]" aria-label={t('global.state.loading')} />
      ) : search.isError ? (
        <p role="alert" className="mt-3 text-sm text-[#8A4316]">{t('global.error.generic.title')}</p>
      ) : jobs.length === 0 ? (
        <p className="mt-3 text-sm text-ink/75">{t('share.none')}</p>
      ) : (
        <>
          <textarea aria-labelledby={`share-${audience}`} rows={10} className={`${fieldClass} mt-3 text-sm leading-relaxed`} value={text} onChange={(event) => { setEdited(event.target.value); setCopied(false); }} />
          <div className="mt-3 flex flex-wrap gap-2">
            <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" className={primaryButton}><Share2 size={16} aria-hidden="true" /> {t('share.whatsapp')}</a>
            <button type="button" className={secondaryButton} onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => setCopied(false))}><Copy size={16} aria-hidden="true" /> {copied ? t('letter.copied') : t('letter.copy')}</button>
            <span role="status" className="sr-only">{copied ? t('letter.copied') : ''}</span>
          </div>
        </>
      )}
    </section>
  );
}

export function ShareKit() {
  return (
    <div>
      <p className="max-w-2xl text-ink/80">{t('share.intro')}</p>
      <div className="mt-8 grid gap-10 lg:grid-cols-2">{LISTS.map((list) => <ShareList key={list.audience} list={list} />)}</div>
    </div>
  );
}
