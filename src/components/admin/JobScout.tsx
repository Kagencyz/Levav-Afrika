// PDR-0028: the admin desk's job scout. Levav reads vacancy pages from sources
// the admin controls and drafts each advert; the admin checks every draft in
// the curated job form and publishes it. Nothing is published from here
// without that step.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { CheckCircle2, ExternalLink, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { locales, t, type CopyKey } from '@/copy';
import { JobForm, type JobFormInitial } from '@/components/jobs/JobForm';
import { errorMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type RouterOutputs = inferRouterOutputs<AppRouter>;
type ReadResult = RouterOutputs['scout']['readVacancy'];
type CheckResult = RouterOutputs['scout']['checkSource'];
type Draft = ReadResult['drafts'][number];
type SourceKind = 'board' | 'employer' | 'government' | 'ngo';
const KINDS: SourceKind[] = ['board', 'employer', 'government', 'ngo'];

/** Server codes map to approved copy; anything else falls back to the shared message. */
function scoutError(error: unknown): string | null {
  if (!error) return null;
  const code = (error as { message?: string }).message ?? '';
  const key = `scout.error.${code}`;
  return key in locales['en-ZM'] ? t(key as CopyKey) : errorMessage(error);
}

function ErrorLine({ error }: { error: unknown }) {
  const message = scoutError(error);
  if (!message) return null;
  return <p role="alert" className="mt-3 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{message}</p>;
}

function draftToInitial(draft: Draft, result: ReadResult): JobFormInitial {
  return {
    ...draft,
    requirements: draft.requirements,
    sourceName: result.sourceName,
    sourceUrl: result.url,
  };
}

function DraftCard({ draft, result, onPublished, alreadyPublished = false, scoutDraft }: { draft: Draft; result: ReadResult; onPublished: () => void; alreadyPublished?: boolean; scoutDraft?: { id: string; index: number } }) {
  const [open, setOpen] = useState(false);
  const utils = trpc.useUtils();
  const publish = trpc.jobs.adminCreateCurated.useMutation({
    onSuccess: () => {
      setOpen(false);
      onPublished();
      void utils.jobs.adminQueue.invalidate();
    },
  });

  // Live state comes from the server (the listings), so it survives a reload or a second admin.
  const isLive = publish.isSuccess || alreadyPublished;

  return (
    <li className="rounded-2xl border border-rule bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="font-display text-lg text-ink">{draft.title}</h4>
          <p className="mt-1 text-sm text-ink/65">{draft.employerName}{draft.closesAt ? ` · ${formatDate(draft.closesAt)}` : ''}</p>
        </div>
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-malachite">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t('scout.drafts.published')}
          </span>
        ) : draft.closed ? (
          <span className="rounded-full border border-rule px-3 py-1 text-xs text-ink/65">{t('scout.drafts.closed')}</span>
        ) : (
          <button type="button" className={secondaryButton} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            {open ? t('scout.drafts.hide') : t('scout.drafts.review')}
          </button>
        )}
      </div>
      {draft.warnings.length > 0 && !isLive && (
        <ul className="mt-4 space-y-1.5 text-sm text-[#8A4316]">
          {draft.warnings.map((warning) => (
            <li key={warning} className="flex gap-2"><span aria-hidden="true">•</span>{t(`scout.warning.${warning}` as CopyKey, { words: draft.doubt ?? '' })}</li>
          ))}
        </ul>
      )}
      {open && !isLive && (
        <div className="mt-6 border-t border-rule pt-6">
          <JobForm
            mode="curated"
            initial={draftToInitial(draft, result)}
            submitLabel={t('jobs.form.submit.create')}
            pending={publish.isPending}
            error={publish.error}
            onSubmit={(payload, extras) => publish.mutate({
              ...payload,
              applyMethod: payload.applyMethod === 'email' ? 'email' : 'external_url',
              employerName: extras.employerName ?? '',
              sourceName: extras.sourceName ?? '',
              sourceUrl: extras.sourceUrl ?? '',
              scoutDraft,
            })}
          />
        </div>
      )}
    </li>
  );
}

function Drafts({ result }: { result: ReadResult }) {
  const [published, setPublished] = useState(0);
  const ref = useRef<HTMLElement>(null);
  // Drafts can come from a source further down the page: bring them into view.
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  }, []);
  return (
    <section ref={ref} aria-live="polite" className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl text-ink">{t('scout.drafts.title', { source: result.sourceName })}</h3>
        <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-[#8A4316] underline-offset-4 hover:underline">
          {t('scout.drafts.open')}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
      {result.alreadyListed && published === 0 && <p className="mt-3 text-sm text-ink/65">{t('scout.drafts.alreadyListed')}</p>}
      {result.drafts.length === 0 ? (
        <p className="mt-3 text-sm text-ink/65">{t('scout.drafts.none')}</p>
      ) : (
        <ul className="mt-4 space-y-4">
          {result.drafts.map((draft, index) => (
            <DraftCard key={`${result.url}-${index}`} draft={draft} result={result} onPublished={() => setPublished((n) => n + 1)} />
          ))}
        </ul>
      )}
    </section>
  );
}

type QueueItem = RouterOutputs['scout']['queue']['items'][number];

function QueueRow({ item }: { item: QueueItem }) {
  const utils = trpc.useUtils();
  const skip = trpc.scout.skipDraft.useMutation({ onSuccess: () => { void utils.scout.queue.invalidate(); void utils.admin.overview.invalidate(); } });
  const result: ReadResult = { url: item.pageUrl ?? item.advertUrl, sourceName: item.sourceName, alreadyListed: false, drafts: item.drafts };
  return (
    <li className="rounded-2xl border border-rule p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="min-w-0">
          <p className="font-medium text-ink">{item.advertTitle}</p>
          <p className="mt-0.5 text-xs text-ink/65">{item.sourceName} · {formatDate(item.createdAt)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a href={result.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm text-[#8A4316] underline-offset-4 hover:underline">
            {t('scout.drafts.open')}
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <button type="button" className={secondaryButton} aria-disabled={skip.isPending} onClick={() => !skip.isPending && skip.mutate({ id: item.id })}>
            {t('scout.queue.skip')}
          </button>
        </div>
      </div>
      {item.status === 'failed' && item.errorCode && (
        <p className="mt-3 text-sm text-ink/65">{scoutError({ message: item.errorCode }) ?? t('scout.queue.failed')}</p>
      )}
      {item.status === 'pending' && (
        <ul className="mt-4 space-y-4">
          {item.drafts.map((draft, index) => (
            <DraftCard key={`${item.id}-${index}`} draft={draft} result={result} alreadyPublished={draft.published} scoutDraft={{ id: item.id, index }} onPublished={() => { void utils.scout.queue.invalidate(); void utils.admin.overview.invalidate(); }} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Publishes drafts with nothing to check. The admin sees exactly which ones first. */
function PublishReady({ items }: { items: QueueItem[] }) {
  const utils = trpc.useUtils();
  const publish = trpc.jobs.adminPublishReady.useMutation({
    onSettled: () => {
      void utils.scout.queue.invalidate();
      void utils.admin.overview.invalidate();
      void utils.jobs.adminQueue.invalidate();
    },
  });
  const ready = items.flatMap((item) => item.drafts.map((draft, index) => ({ item, draft, index }))).filter(({ draft }) => draft.ready && !draft.published).slice(0, 25);
  if (ready.length === 0 && !publish.data) return null;
  return (
    <div className="mt-4 rounded-2xl border border-[#A8541F]/30 p-5">
      {ready.length > 0 && (
        <>
          <h4 className="font-display text-lg text-ink">{ready.length === 1 ? t('scout.ready.title.one') : t('scout.ready.title', { count: ready.length })}</h4>
          <p className="mt-1 text-sm text-ink/75">{t('scout.ready.body')}</p>
          <ul className="mt-4 max-h-80 divide-y divide-rule overflow-y-auto border-y border-rule text-sm" tabIndex={0} aria-label={t('scout.ready.list')}>
            {ready.map(({ item, draft, index }) => (
              <li key={`${item.id}-${index}`} className="py-2.5">
                <a href={item.pageUrl ?? item.advertUrl} target="_blank" rel="noopener noreferrer" className="font-medium text-ink underline-offset-4 hover:underline">{draft.title}</a>
                <span className="block text-ink/70">{[draft.employerName, draft.city ?? draft.province, draft.closesAt ? t('jobs.card.closes', { date: formatDate(draft.closesAt) }) : t('scout.ready.noDate')].filter(Boolean).join(' · ')}</span>
              </li>
            ))}
          </ul>
          <button
            type="button" className={`${primaryButton} mt-4 w-full sm:w-auto`} aria-disabled={publish.isPending}
            onClick={() => !publish.isPending && publish.mutate({ posts: ready.map(({ item, index }) => ({ id: item.id, index })) })}
          >
            {publish.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {ready.length === 1 ? t('scout.ready.action.one') : t('scout.ready.action', { count: ready.length })}
          </button>
        </>
      )}
      {publish.data && <p role="status" className="mt-3 text-sm text-ink/75">{t('scout.ready.done', { published: publish.data.published, left: publish.data.left })}</p>}
      <ErrorLine error={publish.error} />
    </div>
  );
}

function WaitingQueue() {
  const utils = trpc.useUtils();
  const queue = trpc.scout.queue.useQuery();
  const runNow = trpc.scout.runNow.useMutation({
    onSuccess: () => {
      void utils.scout.queue.invalidate();
      void utils.admin.overview.invalidate();
      void utils.scout.sources.invalidate();
    },
  });
  const items = queue.data?.items ?? [];
  const counts = queue.data?.counts ?? { pending: 0, queued: 0, failed: 0 };
  const pending = items.filter((item) => item.status === 'pending');
  const queued = items.filter((item) => item.status === 'queued');
  const failed = items.filter((item) => item.status === 'failed');
  const ran = runNow.data;
  return (
    <section className="mt-8" aria-labelledby="scout-queue-title">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h3 id="scout-queue-title" className="font-display text-xl text-ink">{t('scout.queue.title', { count: counts.pending })}</h3>
        <button type="button" className={secondaryButton} aria-disabled={runNow.isPending} onClick={() => !runNow.isPending && runNow.mutate()}>
          {runNow.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t('scout.queue.runNow')}
        </button>
      </div>
      <p className="mt-2 text-sm text-ink/65">{t('scout.queue.body')}</p>
      {counts.queued > 0 && <p className="mt-2 text-sm text-ink/65">{(counts.queued === 1 ? t('scout.queue.reading.one') : t('scout.queue.reading', { count: counts.queued }))}</p>}
      {ran && !ran.stoppedBy && (
        <p role="status" className="mt-2 text-sm text-ink/65">
          {ran.step === 'read'
            ? (ran.pending === 1 ? t('scout.queue.ranRead.one') : t('scout.queue.ranRead', { count: ran.pending }))
            : ran.step === 'discover' && ran.queuedNew > 0
              ? (ran.queuedNew === 1 ? t('scout.queue.ranDiscover.one') : t('scout.queue.ranDiscover', { count: ran.queuedNew }))
              : ran.step === 'discover'
                ? t('scout.queue.ranNone')
                : ran.noSources
                  ? t('scout.queue.ranNoSources')
                  : t('scout.queue.ranIdle')}
        </p>
      )}
      {/* A run that stopped on the daily limit or the AI switch says so, never "Done". */}
      <ErrorLine error={ran?.stoppedBy ? { message: ran.stoppedBy } : runNow.error ?? queue.error} />
      {queue.isLoading && <p className="mt-3 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('scout.queue.loading')}</p>}
      {queue.data && counts.pending === 0 && counts.failed === 0 && counts.queued === 0 && <p className="mt-3 text-sm text-ink/65">{t('scout.queue.empty')}</p>}
      <PublishReady items={pending} />
      {pending.length > 0 && <ul className="mt-4 space-y-4">{pending.map((item) => <QueueRow key={item.id} item={item} />)}</ul>}
      {queued.length > 0 && (
        <details className="mt-4 rounded-2xl border border-rule p-4">
          <summary className="cursor-pointer rounded-md text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] focus-visible:ring-offset-2 focus-visible:ring-offset-paper">{t('scout.queue.queuedTitle', { count: counts.queued })}</summary>
          <ul className="mt-4 space-y-3">{queued.map((item) => <QueueRow key={item.id} item={item} />)}</ul>
        </details>
      )}
      {failed.length > 0 && (
        <details className="mt-4 rounded-2xl border border-rule p-4">
          <summary className="cursor-pointer rounded-md text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] focus-visible:ring-offset-2 focus-visible:ring-offset-paper">{t('scout.queue.failedTitle', { count: counts.failed })}</summary>
          <ul className="mt-4 space-y-3">{failed.map((item) => <QueueRow key={item.id} item={item} />)}</ul>
        </details>
      )}
    </section>
  );
}

/** PDR-0065: open jobs that still show only a summary. Keeps going by itself while this page is open. */
function FullDetails() {
  const [on, setOn] = useState(false);
  const { data, dataUpdatedAt } = trpc.scout.detailsLeft.useQuery(undefined, { refetchInterval: on ? 10_000 : false });
  const utils = trpc.useUtils();
  // Only a count taken after the start says anything about it.
  const start = trpc.scout.fillDetails.useMutation({ onSuccess: () => utils.scout.detailsLeft.invalidate(), onError: () => setOn(false) });
  const { mutate, isPending } = start;
  const run = useRef({ at: 0, left: -1, still: 0 });
  // Runs on every answer, changed or not, so it always notices when a run has ended.
  useEffect(() => {
    if (!on || !data || isPending || dataUpdatedAt < run.current.at + 1000) return;
    if (data.limited || data.left === 0) return setOn(false);
    if (data.working || Date.now() - run.current.at < 30_000) return;
    // Two starts in a row that changed nothing: stop, rather than claim to be working.
    const still = data.left === run.current.left ? run.current.still + 1 : 0;
    if (data.ready === 0 || still >= 2) return setOn(false);
    run.current = { at: Date.now(), left: data.left, still };
    mutate({ again: false });
  }, [on, data, dataUpdatedAt, isPending, mutate]);
  if (!data || (data.left + data.failed === 0 && !on)) return null;
  const begin = () => { run.current = { at: Date.now(), left: -1, still: 0 }; setOn(true); mutate({ again: true }); };
  return (
    <section className="mt-8 rounded-2xl border border-rule p-5" aria-labelledby="scout-details">
      <h3 id="scout-details" className="font-display text-xl text-ink">{t('scout.details.title')}</h3>
      <p role="status" className="mt-2 text-sm text-ink/80">{data.left === 1 ? t('scout.details.left.one') : t('scout.details.left', { count: data.left })}</p>
      {data.failed > 0 && <p className="mt-1 text-sm text-ink/80">{t('scout.details.failed', { count: data.failed })}</p>}
      <p className="mt-1 text-sm text-ink/65">{t(on ? 'scout.details.working' : 'scout.details.body')}</p>
      <button type="button" className={`${secondaryButton} mt-4`} aria-disabled={on} onClick={() => !on && begin()}>
        {on && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {t('scout.details.start')}
      </button>
      <ErrorLine error={start.error ?? (data.limited ? { message: 'SCOUT_LIMIT' } : null)} />
    </section>
  );
}

function AddSource() {
  const utils = trpc.useUtils();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<SourceKind>('employer');
  const [listingUrl, setListingUrl] = useState('');
  const [listingType, setListingType] = useState<'page' | 'feed'>('page');
  const [jobsOnly, setJobsOnly] = useState(false);
  const save = trpc.scout.saveSource.useMutation({
    onSuccess: () => {
      setName('');
      setListingUrl('');
      void utils.scout.sources.invalidate();
    },
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    save.mutate({ name, kind, listingUrl, listingType, jobsOnly: listingType === 'feed' && jobsOnly, active: true });
  };
  return (
    <details className="mt-6 rounded-2xl border border-rule p-5">
      <summary className="cursor-pointer rounded-md text-sm font-medium text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A8541F] focus-visible:ring-offset-2 focus-visible:ring-offset-paper">{t('scout.add.title')}</summary>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="scout-name" className="block text-sm font-medium text-ink">{t('scout.add.name')}</label>
          <input id="scout-name" required minLength={2} maxLength={160} className={`${fieldClass} mt-2`} value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label htmlFor="scout-kind" className="block text-sm font-medium text-ink">{t('scout.add.kind')}</label>
          <select id="scout-kind" className={`${fieldClass} mt-2`} value={kind} onChange={(e) => setKind(e.target.value as SourceKind)}>
            {KINDS.map((value) => <option key={value} value={value}>{t(`scout.source.kind.${value}` as CopyKey)}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="scout-listing" className="block text-sm font-medium text-ink">{t('scout.add.listing')}</label>
          <select id="scout-listing" className={`${fieldClass} mt-2`} value={listingType} onChange={(e) => setListingType(e.target.value as 'page' | 'feed')}>
            <option value="page">{t('scout.add.listing.page')}</option>
            <option value="feed">{t('scout.add.listing.feed')}</option>
          </select>
        </div>
        <div className="flex items-end">
          {listingType === 'feed' && (
            <label className="flex min-h-11 items-center gap-2 text-sm text-ink">
              <input type="checkbox" className="h-4 w-4 accent-[#A8541F]" checked={jobsOnly} onChange={(e) => setJobsOnly(e.target.checked)} />
              {t('scout.add.jobsOnly')}
            </label>
          )}
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="scout-url" className="block text-sm font-medium text-ink">{t('scout.add.url')}</label>
          <input id="scout-url" type="url" required maxLength={1000} placeholder="https://" className={`${fieldClass} mt-2`} value={listingUrl} onChange={(e) => setListingUrl(e.target.value)} />
        </div>
        <div className="sm:col-span-2">
          <button type="submit" className={primaryButton} disabled={save.isPending}>
            {save.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {t('scout.add.submit')}
          </button>
          <ErrorLine error={save.error} />
        </div>
      </form>
    </details>
  );
}

export function JobScout() {
  const utils = trpc.useUtils();
  const status = trpc.scout.status.useQuery();
  const sources = trpc.scout.sources.useQuery();
  const [pasted, setPasted] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [read, setRead] = useState<ReadResult | null>(null);

  const afterUse = () => {
    setBusy(null);
    void utils.scout.status.invalidate();
  };
  const checkSource = trpc.scout.checkSource.useMutation({
    onSuccess: (result) => {
      setCheck(result);
      setRead(null);
      void utils.scout.sources.invalidate();
    },
    onSettled: afterUse,
  });
  const readVacancy = trpc.scout.readVacancy.useMutation({ onSuccess: setRead, onSettled: afterUse });
  const available = status.data?.available ?? false;
  const working = checkSource.isPending || readVacancy.isPending;
  const toggle = trpc.scout.saveSource.useMutation({ onSuccess: () => utils.scout.sources.invalidate() });

  const readUrl = (url: string, sourceId?: string) => {
    if (working) return;
    setBusy(url);
    readVacancy.mutate({ url, sourceId });
  };

  return (
    <div className="max-w-3xl">
      <h2 className="font-display text-2xl text-ink">{t('scout.title')}</h2>
      <p className="mt-2 text-sm leading-relaxed text-ink/65">{t('scout.body')}</p>
      {status.data && available && (
        <p className="mt-2 text-sm text-ink/65">{t('scout.remaining', { checks: status.data.checksLeft, reads: status.data.readsLeft })}</p>
      )}
      {status.data && !available && <p className="mt-4 rounded-xl border border-rule p-4 text-sm text-ink">{t('scout.unavailable')}</p>}
      {(status.isLoading || (available && sources.isLoading)) && (
        <p role="status" className="mt-6 inline-flex items-center gap-2 text-sm text-ink/65">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          {t('scout.loading')}
        </p>
      )}
      {(status.isError || sources.isError) && (
        <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{t('scout.loadError')}</p>
      )}

      {available && (
        <>
          <FullDetails />
      <WaitingQueue />
          <form
            className="mt-10"
            onSubmit={(event) => {
              event.preventDefault();
              readUrl(pasted.trim());
            }}
          >
            <label htmlFor="scout-paste" className="block text-sm font-medium text-ink">{t('scout.paste.label')}</label>
            <p id="scout-paste-hint" className="mt-1 text-sm text-ink/65">{t('scout.paste.hint')}</p>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="scout-paste"
                type="url"
                required
                maxLength={1000}
                placeholder="https://"
                aria-describedby="scout-paste-hint"
                className={`${fieldClass} flex-1`}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
              />
              <button type="submit" className={primaryButton} aria-disabled={working}>
                {busy === pasted.trim() && readVacancy.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                {t('scout.paste.submit')}
              </button>
            </div>
          </form>
          <ErrorLine error={readVacancy.error ?? checkSource.error ?? toggle.error} />
          {read && <Drafts key={read.url} result={read} />}

          <section className="mt-10">
            <h3 className="font-display text-xl text-ink">{t('scout.sources.title')}</h3>
            {sources.data && sources.data.length === 0 && <p className="mt-3 text-sm text-ink/65">{t('scout.sources.empty')}</p>}
            <ul className="mt-4 divide-y divide-rule border-y border-rule">
              {(sources.data ?? []).map((source) => (
                <li key={source.id} className="py-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-ink">{source.name}</p>
                      <p className="mt-0.5 break-all text-xs text-ink/65">
                        {t(`scout.source.kind.${source.kind}` as CopyKey)}{source.listingType === 'feed' ? ` · ${t('scout.source.feed')}` : ''} · {new URL(source.listingUrl).hostname.replace(/^www\./, '')}
                      </p>
                    </div>
                    <p className="text-xs text-ink/65">
                      {!source.active
                        ? t('scout.source.paused')
                        : source.lastError && (source.lastErrorAt ?? source.lastCheckedAt)
                          ? t('scout.source.failed', { time: formatDate((source.lastErrorAt ?? source.lastCheckedAt)!) })
                          : source.lastCheckedAt
                          ? t('scout.source.checked', { time: formatDate(source.lastCheckedAt), count: source.lastFoundCount ?? 0 })
                          : t('scout.source.never')}
                    </p>
                  </div>
                  {source.active && source.lastError && (
                    <p className="mt-2 text-sm text-ink/65">{scoutError({ message: source.lastError })}</p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    {source.active && (
                      <>
                        <button
                          type="button"
                          className={secondaryButton}
                          aria-disabled={working}
                          onClick={() => {
                            if (working) return;
                            setBusy(source.id);
                            checkSource.mutate({ sourceId: source.id });
                          }}
                        >
                          {busy === source.id && checkSource.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                          {t('scout.source.check')}
                        </button>
                        <button type="button" className={secondaryButton} aria-disabled={working} onClick={() => readUrl(source.listingUrl, source.id)}>
                          {busy === source.listingUrl && readVacancy.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                          {t('scout.source.readPage')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className={secondaryButton}
                      aria-disabled={toggle.isPending}
                      onClick={() => !toggle.isPending && toggle.mutate({ id: source.id, name: source.name, kind: source.kind, listingUrl: source.listingUrl, listingType: source.listingType, jobsOnly: source.jobsOnly, active: !source.active })}
                    >
                      {source.active ? t('scout.source.pause') : t('scout.source.resume')}
                    </button>
                  </div>

                  {check?.sourceId === source.id && (
                    <div className="mt-5 rounded-2xl border border-rule p-4">
                      <h4 className="text-sm font-medium text-ink">{t('scout.results.title', { source: check.sourceName })}</h4>
                      {check.adverts.length === 0 ? (
                        <p className="mt-2 text-sm text-ink/65">{t('scout.results.empty', { count: check.alreadyListedCount })}</p>
                      ) : (
                        <ul className="mt-3 space-y-2">
                          {check.adverts.map((advert) => (
                            <li key={advert.url} className="flex flex-wrap items-center justify-between gap-2">
                              <a href={advert.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-words text-sm text-ink underline-offset-4 hover:underline">
                                {advert.title}
                              </a>
                              <button type="button" className={secondaryButton} aria-disabled={working} onClick={() => readUrl(advert.url, source.id)}>
                                {busy === advert.url && readVacancy.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                                {t('scout.results.read')}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <AddSource />
          </section>
        </>
      )}
    </div>
  );
}
