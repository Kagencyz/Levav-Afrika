import { useRef, useState } from 'react';
import { StateMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { when } from '@/components/quickwork/Booking';
import { ReviewBody, WorkPicture } from '@/components/quickwork/Showcase';
import { t } from '@/copy';
import { trpc } from '@/providers/trpc';

const wrong = 'mt-3 text-sm font-medium text-[#8A4316]';

/** PDR-0067: photos of work waiting to be shown, and reviews a talent has asked Levav to check. */
export function AdminShowcase() {
  return (
    <div className="mt-12 space-y-12">
      <WorkQueue />
      <ReviewQueue />
    </div>
  );
}

function WorkQueue() {
  const utils = trpc.useUtils();
  const queue = trpc.showcase.adminQueue.useQuery();
  const heading = useRef<HTMLHeadingElement>(null);
  const decide = trpc.showcase.adminReview.useMutation({ onSuccess: () => heading.current?.focus(), onSettled: () => void utils.showcase.adminQueue.invalidate() });
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');
  return (
    <section aria-labelledby="admin-work">
      <h2 id="admin-work" ref={heading} tabIndex={-1} className="scroll-mt-24 focus:outline-none font-display text-2xl text-ink">{t('showcase.admin.work')}</h2>
      <p className="mt-2 text-sm text-ink/80">{t('showcase.admin.work.body')}</p>
      <p role="status" className={decide.isSuccess ? 'mt-3 text-sm font-medium text-[#0E5A47]' : 'sr-only'}>{decide.isSuccess && t('showcase.admin.saved')}</p>
      {decide.error && <p role="alert" className={wrong}>{t('showcase.admin.error')}</p>}
      {queue.isPending && <p role="status" className="mt-6 text-sm text-ink/65">{t('quickwork.loading')}</p>}
      {queue.isError && <p role="alert" className={wrong}>{t('work.load.error')}</p>}
      {queue.data?.length === 0 && <div className="mt-6"><StateMessage title={t('showcase.admin.work.empty')} /></div>}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2">
        {queue.data?.map((sample) => (
          <li key={sample.id} className="rounded-2xl border border-rule p-5">
            <a href={sample.url} target="_blank" rel="noreferrer"><WorkPicture src={sample.url} alt={sample.title} className="max-h-96 min-h-40 w-full rounded-xl bg-ink/[0.04] object-contain" /></a>
            <h3 className="mt-3 break-words font-display text-lg text-ink">{sample.title}</h3>
            {sample.about && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/80">{sample.about}</p>}
            <p className="mt-1 text-sm text-ink/65">{sample.name}, {formatDate(sample.createdAt)}</p>
            {rejecting === sample.id && (
              <label className="mt-3 block text-sm text-ink">{t('showcase.admin.note')}
                <input autoFocus maxLength={200} className={`${fieldClass} mt-1`} value={note} onChange={(event) => setNote(event.target.value)} />
              </label>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className={primaryButton} aria-disabled={decide.isPending} onClick={() => !decide.isPending && decide.mutate({ id: sample.id, decision: 'approve' })}>{t('showcase.admin.approve')}</button>
              <button
                type="button"
                className={secondaryButton}
                aria-disabled={decide.isPending || (rejecting === sample.id && !note.trim())}
                onClick={() => {
                  if (rejecting !== sample.id) { setRejecting(sample.id); setNote(''); return; }
                  if (!decide.isPending && note.trim()) decide.mutate({ id: sample.id, decision: 'reject', note: note.trim() });
                }}
              >{t('showcase.admin.reject')}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReviewQueue() {
  const utils = trpc.useUtils();
  const queue = trpc.reviews.adminReported.useQuery();
  const heading = useRef<HTMLHeadingElement>(null);
  const [short, setShort] = useState<string | null>(null);
  const decide = trpc.reviews.adminDecide.useMutation({ onSuccess: () => heading.current?.focus(), onSettled: () => void utils.reviews.adminReported.invalidate() });
  const [notes, setNotes] = useState<Record<string, string>>({});
  return (
    <section aria-labelledby="admin-reviews">
      <h2 id="admin-reviews" ref={heading} tabIndex={-1} className="scroll-mt-24 focus:outline-none font-display text-2xl text-ink">{t('showcase.admin.reviews')}</h2>
      <p className="mt-2 text-sm text-ink/80">{t('showcase.admin.reviews.body')}</p>
      <p role="status" className={decide.isSuccess ? 'mt-3 text-sm font-medium text-[#0E5A47]' : 'sr-only'}>{decide.isSuccess && t('showcase.admin.saved')}</p>
      {decide.error && <p role="alert" className={wrong}>{t(decide.error.message === 'REVIEW_OWN' ? 'showcase.admin.own' : 'showcase.admin.error')}</p>}
      {queue.isPending && <p role="status" className="mt-6 text-sm text-ink/65">{t('quickwork.loading')}</p>}
      {queue.isError && <p role="alert" className={wrong}>{t('work.load.error')}</p>}
      {queue.data?.length === 0 && <div className="mt-6"><StateMessage title={t('showcase.admin.reviews.empty')} /></div>}
      <ul className="mt-6 grid gap-4 lg:grid-cols-2">
        {queue.data?.map((row) => {
          const note = (notes[row.id] ?? '').trim();
          const choose = (decision: 'keep' | 'remove') => () => { setShort(note.length < 5 ? row.id : null); if (!decide.isPending && note.length >= 5) decide.mutate({ id: row.id, decision, note }); };
          return (
            <li key={row.id} className="rounded-2xl border border-rule p-5">
              <h3 className="break-words font-display text-lg text-ink">{row.title}</h3>
              <p className="mt-1 break-all text-sm text-ink/80">{t('showcase.admin.client', { email: row.clientEmail ?? '' })}</p>
              <p className="mt-1 text-sm text-ink/80">{t('showcase.admin.times', { start: when(row.startsAt), checked: row.checkedInAt ? when(row.checkedInAt) : t('showcase.admin.notCheckedIn') })}</p>
              <p className="mt-3 whitespace-pre-line break-words border-l-2 border-[#A8541F] pl-3 text-sm text-ink">{t('showcase.admin.reason', { name: row.talentName, note: row.reportNote ?? '' })}</p>
              <ReviewBody review={row} />
              <label className="mt-4 block text-sm text-ink">{t('showcase.admin.decision')}
                <input maxLength={200} className={`${fieldClass} mt-1`} value={notes[row.id] ?? ''} onChange={(event) => setNotes({ ...notes, [row.id]: event.target.value })} />
              </label>
              {short === row.id && note.length < 5 && <p role="alert" className={wrong}>{t('review.short', { min: 5 })}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={primaryButton} aria-disabled={decide.isPending} onClick={choose('keep')}>{t('showcase.admin.keep')}</button>
                <button type="button" className={secondaryButton} aria-disabled={decide.isPending} onClick={choose('remove')}>{t('showcase.admin.remove')}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
