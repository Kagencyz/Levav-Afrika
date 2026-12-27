import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { StateMessage, fieldClass, formatDate, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

const KNOWN = ['CERT_CHANGED', 'CERT_OWN'];

/** PDR-0054: an admin compares each certificate with what the member wrote. The picture is deleted with the decision. */
export function AdminCertificates() {
  const utils = trpc.useUtils();
  const queue = trpc.certificates.adminQueue.useQuery();
  const review = trpc.certificates.adminReview.useMutation({ onSettled: () => void utils.certificates.adminQueue.invalidate() });
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [rejecting, setRejecting] = useState<string | null>(null);
  const heading = <h2 id="admin-certs" className="font-display text-2xl text-ink">{t('cert.admin.heading')}</h2>;

  if (queue.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (queue.isError) {
    return (
      <section aria-labelledby="admin-certs">
        {heading}
        <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">{t('cert.admin.error')}</p>
        <button type="button" className={`${secondaryButton} mt-4`} onClick={() => void queue.refetch()}>{t('photo.retry')}</button>
      </section>
    );
  }
  return (
    <section aria-labelledby="admin-certs">
      {heading}
      <p className="mt-2 max-w-2xl text-sm text-ink/80">{t('cert.admin.body')}</p>
      {review.error && <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">{t(KNOWN.includes(review.error.message) ? `cert.admin.${review.error.message}` as CopyKey : 'cert.error.generic')}</p>}
      {queue.data.length === 0 ? <div className="mt-6"><StateMessage title={t('cert.admin.empty')} /></div> : (
        <ul className="mt-6 grid gap-4 lg:grid-cols-2">
          {queue.data.map((row) => {
            const id = row.educationId;
            const url = `/api/certificate/${id}?v=${row.version}`;
            const note = notes[id] ?? '';
            return (
              <li key={`${id}-${row.version}`} className="rounded-2xl border border-rule p-5 [overflow-wrap:anywhere]">
                <a href={url} target="_blank" rel="noreferrer" className="block rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]">
                  <img src={url} alt={t('cert.admin.alt', { name: row.name })} className="max-h-96 w-full rounded-xl border border-rule bg-white object-contain" />
                  <span className="mt-2 inline-block text-sm text-[#8A4316] underline underline-offset-4">{t('cert.admin.open')}</span>
                </a>
                <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  <dt className="text-ink/75">{t('cert.admin.name')}</dt><dd className="font-semibold text-ink">{row.claim.name}</dd>
                  <dt className="text-ink/75">{t('talent.edu.qualification')}</dt><dd className="font-semibold text-ink">{[row.claim.qualification, row.claim.fieldOfStudy].filter(Boolean).join(', ')}</dd>
                  <dt className="text-ink/75">{t('talent.edu.institution')}</dt><dd className="font-semibold text-ink">{row.claim.institution}</dd>
                  {row.claim.startYear && <><dt className="text-ink/75">{t('talent.exp.start')}</dt><dd className="font-semibold text-ink">{row.claim.startYear}</dd></>}
                  <dt className="text-ink/75">{t('talent.exp.end')}</dt><dd className="font-semibold text-ink">{row.claim.endYear ?? t('cert.admin.noYear')}</dd>
                </dl>
                <p className="mt-2 text-xs text-ink/75">{row.email} · {formatDate(row.submittedAt)}</p>
                {row.own ? <p className="mt-4 text-sm font-medium text-[#8A4316]">{t('cert.admin.CERT_OWN')}</p> : (
                  <>
                    {rejecting === id && (
                      <div className="mt-4">
                        <label htmlFor={`cert-note-${id}`} className="text-sm text-ink/80">{t('photo.admin.note')}</label>
                        <input id={`cert-note-${id}`} maxLength={200} placeholder={t('cert.admin.notePlaceholder')} className={`${fieldClass} mt-1 text-sm`} value={note} onChange={(event) => setNotes({ ...notes, [id]: event.target.value })} />
                      </div>
                    )}
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button type="button" className={primaryButton} aria-disabled={review.isPending} onClick={() => !review.isPending && review.mutate({ educationId: id, version: row.version, decision: 'seen' })}>{t('cert.admin.seen')}</button>
                      <button type="button" className={secondaryButton} aria-disabled={review.isPending || (rejecting === id && !note.trim())} onClick={() => {
                        if (rejecting !== id) setRejecting(id);
                        else if (!review.isPending && note.trim()) review.mutate({ educationId: id, version: row.version, decision: 'reject', note: note.trim() });
                      }}>{t('cert.admin.reject')}</button>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
