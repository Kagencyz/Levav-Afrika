import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t } from '@/copy';
import { StateMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

/** PDR-0035: admins check each new talent photo before anyone else sees it. */
export function AdminPhotos() {
  const utils = trpc.useUtils();
  const queue = trpc.photo.adminQueue.useQuery();
  const review = trpc.photo.adminReview.useMutation({ onSettled: () => void utils.photo.adminQueue.invalidate() });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);

  if (queue.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (queue.isError) {
    return (
      <section aria-labelledby="admin-photos">
        <h2 id="admin-photos" className="font-display text-2xl text-ink">{t('photo.admin.heading')}</h2>
        <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">{t('photo.admin.error')}</p>
        <button type="button" className={`${secondaryButton} mt-4`} onClick={() => void queue.refetch()}>{t('photo.retry')}</button>
      </section>
    );
  }
  const rows = queue.data ?? [];

  return (
    <section aria-labelledby="admin-photos">
      <h2 id="admin-photos" className="font-display text-2xl text-ink">{t('photo.admin.heading')}</h2>
      <p className="mt-2 text-sm text-ink/80">{t('photo.admin.body')}</p>
      {review.error && (
        <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">
          {review.error.message === 'PHOTO_CHANGED' ? t('photo.admin.changed') : t('photo.error.generic')}
        </p>
      )}
      {rows.length === 0 ? (
        <div className="mt-6"><StateMessage title={t('photo.admin.empty')} /></div>
      ) : (
        <ul className="mt-6 grid gap-4 sm:grid-cols-2">
          {rows.map((row) => {
            const noteId = `photo-note-${row.talentId}`;
            const note = notes[row.talentId] ?? '';
            return (
              <li key={`${row.talentId}-${row.version}`} className="rounded-2xl border border-rule p-5">
                <div className="flex items-start gap-4">
                  <img src={row.url} alt={t('photo.admin.alt', { name: row.name })} width={112} height={112} className="h-28 w-28 shrink-0 rounded-xl border border-rule object-cover" />
                  <div className="min-w-0">
                    <p className="font-display text-lg text-ink">{row.name}</p>
                    <p className="break-all text-sm text-ink/65">{row.email}</p>
                    <p className="mt-1 text-xs text-ink/65">{formatDate(row.submittedAt)}</p>
                  </div>
                </div>
                {rejecting === row.talentId && (
                  <div className="mt-4">
                    <label htmlFor={noteId} className="text-xs text-ink/65">{t('photo.admin.note')}</label>
                    <input id={noteId} maxLength={200} placeholder={t('photo.admin.notePlaceholder')} className={`${fieldClass} mt-1 text-sm`} value={note} onChange={(event) => setNotes({ ...notes, [row.talentId]: event.target.value })} />
                  </div>
                )}
                <div className="mt-4 flex flex-wrap gap-2">
                  <button type="button" className={primaryButton} aria-disabled={review.isPending} onClick={() => !review.isPending && review.mutate({ talentId: row.talentId, version: row.version, decision: 'approve' })}>
                    {t('photo.admin.approve')}
                  </button>
                  <button
                    type="button"
                    className={secondaryButton}
                    aria-disabled={review.isPending || (rejecting === row.talentId && !note.trim())}
                    onClick={() => {
                      if (rejecting !== row.talentId) return setRejecting(row.talentId);
                      if (!review.isPending && note.trim()) review.mutate({ talentId: row.talentId, version: row.version, decision: 'reject', note: note.trim() });
                    }}
                  >
                    {t('photo.admin.reject')}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
