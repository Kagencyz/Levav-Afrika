// PDR-0054: the certificate for one entry under Education. Choosing a photo sends it; an admin looks at it, then it is deleted.
import { useRef, useState } from 'react';
import { FileUp, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { secondaryButton } from '@/components/jobs/jobUi';
import { documentJpeg } from '@/lib/pickedImage';

const MAX_PICK_BYTES = 25 * 1024 * 1024;
const KNOWN = ['CERT_NOT_AN_IMAGE', 'CERT_TOO_SMALL', 'CERT_TOO_LARGE', 'CERT_TOO_SOON', 'CERT_TOO_MANY', 'CERT_ENTRY_GONE'];
const problem = 'mt-2 text-sm font-medium text-[#8A4316]';

export function CertificateUpload({ educationId, title }: { educationId: string; title: string }) {
  const utils = trpc.useUtils();
  const mine = trpc.certificates.mine.useQuery();
  const status = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const refresh = () => { void utils.certificates.mine.invalidate(); void utils.talent.getOwnProfile.invalidate(); requestAnimationFrame(() => status.current?.focus()); };
  const upload = trpc.certificates.upload.useMutation({ onSuccess: refresh });
  const remove = trpc.certificates.remove.useMutation({ onSuccess: () => { setConfirming(false); refresh(); } });
  const [reading, setReading] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const busy = reading || upload.isPending;

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const field = event.target;
    const file = field.files?.[0];
    if (!file) return;
    upload.reset(); remove.reset(); setUnreadable(false); setReading(true);
    try {
      if (file.size > MAX_PICK_BYTES) throw new Error('size');
      upload.mutate({ educationId, mimeType: 'image/jpeg', base64: await documentJpeg(file) });
    } catch { setUnreadable(true); } finally { field.value = ''; setReading(false); }
  };

  if (!mine.data) return null;
  const proof = mine.data.find((one) => one.educationId === educationId);
  const lapsed = proof && proof.status !== 'rejected' && !proof.current;
  const line = busy ? t('cert.sending') : !proof ? t('cert.none') : lapsed ? t('cert.lapsed') : proof.status === 'pending' ? t('cert.pending') : proof.status === 'seen' ? t('cert.done') : t('cert.rejected', { note: proof.note ?? '' });
  const code = upload.error?.message ?? '';
  return (
    <div className="mt-4 border-t border-rule pt-3">
      <p ref={status} tabIndex={-1} role="status" className="text-sm text-ink/80 [overflow-wrap:anywhere] focus:outline-none">{line}</p>
      {unreadable && <p role="alert" className={problem}>{t('cert.error.CERT_NOT_AN_IMAGE')}</p>}
      {isAgeRequired(upload.error) ? <AgeConfirmation onConfirmed={() => upload.reset()} /> : upload.error && <p role="alert" className={problem}>{t(KNOWN.includes(code) ? `cert.error.${code}` as CopyKey : 'cert.error.generic')}</p>}
      {remove.error && <p role="alert" className={problem}>{t('cert.error.generic')}</p>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {confirming ? (
          <>
            <span className="text-sm text-ink">{t('cert.remove.confirm')}</span>
            <button type="button" className={secondaryButton} aria-disabled={remove.isPending} onClick={() => !remove.isPending && remove.mutate({ educationId })}>{t('cert.remove.yes')}</button>
            <button type="button" className={secondaryButton} onClick={() => setConfirming(false)}>{t('cert.remove.no')}</button>
          </>
        ) : (
          <>
            {(!proof || proof.status !== 'seen' || lapsed) && (
              <button type="button" className={secondaryButton} aria-disabled={busy} aria-label={`${t(proof ? 'cert.again' : 'cert.add')}: ${title}`} onClick={() => !busy && input.current?.click()}>
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileUp size={16} aria-hidden="true" />} {t(proof ? 'cert.again' : 'cert.add')}
              </button>
            )}
            {proof && !busy && <button type="button" className={secondaryButton} aria-label={`${t('cert.remove')}: ${title}`} onClick={() => setConfirming(true)}>{t('cert.remove')}</button>}
          </>
        )}
      </div>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={(event) => void pick(event)} />
    </div>
  );
}
