import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Camera, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

/** Sent size: the server makes its own 320 px copy, so 640 px keeps uploads small on mobile data. */
const SEND_SIZE = 640;
/** Larger files are refused before we try to decode them on the phone. */
const MAX_PICK_BYTES = 25 * 1024 * 1024;
const SERVER_CODES = ['PHOTO_NOT_AN_IMAGE', 'PHOTO_TOO_SMALL', 'PHOTO_TOO_LARGE', 'PHOTO_TOO_SOON'] as const;

const button = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#A8541F]';
const primary = `${button} bg-[#A8541F] text-white hover:bg-[#8A4316]`;
const secondary = `${button} border border-rule text-ink hover:border-ink`;

/** <img> first: phones can read a large photo at a smaller size that way. A full bitmap of a 48-megapixel photo can make the browser reload the page. */
async function decode(file: File): Promise<{ source: ImageBitmap | HTMLImageElement; done: () => void }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; });
    // The address stays valid until the picture is drawn: some browsers read the file only then.
    return { source: img, done: () => URL.revokeObjectURL(url) };
  } catch {
    URL.revokeObjectURL(url);
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    return { source: bitmap, done: () => bitmap.close() };
  }
}

async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

type SendType = 'image/jpeg' | 'image/png' | 'image/webp';
const SEND_TYPES: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];
/** The server's own limit. */
const MAX_SEND_BYTES = 3 * 1024 * 1024;

/** Centre square, as the server crops it, so the preview is what others will see. */
async function square(file: File): Promise<Blob> {
  const { source, done } = await decode(file);
  try {
    const width = 'naturalWidth' in source ? source.naturalWidth : source.width;
    const height = 'naturalHeight' in source ? source.naturalHeight : source.height;
    const side = Math.min(width, height);
    const out = Math.min(SEND_SIZE, side);
    const canvas = document.createElement('canvas');
    canvas.width = out;
    canvas.height = out;
    const context = canvas.getContext('2d');
    if (!context || out === 0) throw new Error('no canvas');
    context.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, out, out);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('encode'))), 'image/jpeg', 0.88));
  } finally {
    done();
  }
}

async function prepare(file: File): Promise<{ blob: Blob; mimeType: SendType; base64: string }> {
  try {
    const blob = await square(file);
    return { blob, mimeType: 'image/jpeg', base64: await toBase64(blob) };
  } catch (error) {
    // The phone could not shrink it. A small enough photo can go as it is: the server makes its own copy.
    if (!SEND_TYPES.includes(file.type) || file.size > MAX_SEND_BYTES) throw error;
    return { blob: file, mimeType: file.type as SendType, base64: await toBase64(file) };
  }
}

/** Set while the person is in their camera or photo library. Still there when the page starts again, it means the phone closed the page. */
const CHOOSING = 'levav.photo.choosing';
const remember = {
  start: () => { try { sessionStorage.setItem(CHOOSING, String(Date.now())); } catch { /* storage is off: only the message is lost */ } },
  end: () => { try { sessionStorage.removeItem(CHOOSING); } catch { /* as above */ } },
  wasClosed: () => { try { return Date.now() - Number(sessionStorage.getItem(CHOOSING) ?? 0) < 10 * 60_000; } catch { return false; } },
};

function errorText(error: { message?: string } | null | undefined): string | null {
  if (!error) return null;
  const code = SERVER_CODES.find((known) => known === error.message);
  return code ? t(`photo.error.${code}` as CopyKey) : t('photo.error.generic');
}

/**
 * The talent's own photo: choosing one from the phone or computer (camera or gallery) saves it, and
 * the square crop shows while it does (PDR-0051). A new photo waits for Levav to check it before others see it.
 */
export function PhotoUpload() {
  const utils = trpc.useUtils();
  const mine = trpc.photo.mine.useQuery();
  const upload = trpc.photo.upload.useMutation({ onSuccess: () => { void utils.photo.mine.invalidate(); clearDraft(); focusStatus(); } });
  const remove = trpc.photo.remove.useMutation({ onSuccess: () => { void utils.photo.mine.invalidate(); setConfirming(false); focusStatus(); } });
  const input = useRef<HTMLInputElement>(null);
  // After each step the button that was pressed disappears; focus moves to the status line (or back
  // to "Remove photo") so keyboard and screen-reader users keep their place.
  const statusRef = useRef<HTMLParagraphElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const focusStatus = () => requestAnimationFrame(() => statusRef.current?.focus());
  const [draft, setDraft] = useState<{ url: string; mimeType: SendType; base64: string } | null>(null);
  const [readError, setReadError] = useState(false);
  const [phoneClosed, setPhoneClosed] = useState(remember.wasClosed);
  const [preparing, setPreparing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [ownFailed, setOwnFailed] = useState<string | null>(null);

  const busy = upload.isPending || preparing;

  function clearDraft() {
    setDraft((current) => {
      if (current) URL.revokeObjectURL(current.url);
      return null;
    });
  }
  useEffect(() => () => { if (draft) URL.revokeObjectURL(draft.url); }, [draft]);

  // Closing the picker, or leaving for another page in Levav, is not the phone closing the page.
  useEffect(() => {
    const field = input.current;
    remember.end();
    field?.addEventListener('cancel', remember.end);
    return () => { field?.removeEventListener('cancel', remember.end); remember.end(); };
  }, [mine.isPending]);

  function choose() {
    if (busy) return;
    setPhoneClosed(false);
    remember.start();
    input.current?.click();
  }

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const picker = event.target;
    const file = picker.files?.[0];
    if (!file) return;
    setReadError(false);
    upload.reset();
    remove.reset();
    if (file.size > MAX_PICK_BYTES) {
      setReadError(true);
      picker.value = '';
      remember.end();
      return;
    }
    setPreparing(true);
    try {
      const { blob, mimeType, base64 } = await prepare(file);
      clearDraft();
      setDraft({ url: URL.createObjectURL(blob), mimeType, base64 });
      focusStatus();
      upload.mutate({ mimeType, base64 });
    } catch {
      setReadError(true);
    } finally {
      // Cleared only now: some phones drop the file as soon as the field is emptied.
      picker.value = '';
      remember.end();
      setPreparing(false);
    }
  }

  if (mine.isPending) {
    return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  }
  if (mine.isError) {
    return (
      <section aria-labelledby="photo-heading" className="rounded-2xl border border-rule p-5">
        <h2 id="photo-heading" className="font-display text-xl text-ink">{t('photo.heading')}</h2>
        <p role="alert" className="mt-2 text-sm font-medium text-[#8A4316]">{t('photo.error.load')}</p>
        <button type="button" className={`${secondary} mt-4`} onClick={() => void mine.refetch()}>{t('photo.retry')}</button>
      </section>
    );
  }
  if (mine.data && !mine.data.hasProfile) {
    return (
      <section aria-labelledby="photo-heading" className="rounded-2xl border border-rule p-5">
        <h2 id="photo-heading" className="font-display text-xl text-ink">{t('photo.heading')}</h2>
        <p className="mt-2 text-sm text-ink/80">{t('photo.needsProfile')}</p>
        <Link to="/profile/create" className={`${secondary} mt-4`}>{t('quickwork.standing.QW_NEEDS_PROFILE.action')}</Link>
      </section>
    );
  }

  const photo = mine.data?.photo ?? null;
  const status = photo
    ? photo.status === 'rejected'
      ? t('photo.status.rejected', { note: photo.reviewNote ?? '' })
      : photo.status === 'approved'
        ? t(mine.data?.hasProfile && mine.data.cardShown ? 'photo.status.approved' : 'photo.status.approvedHidden')
        : t('photo.status.pending')
    : remove.isSuccess ? t('photo.removed') : t('photo.none');

  return (
    <section aria-labelledby="photo-heading" className="rounded-2xl border border-rule p-5">
      <h2 id="photo-heading" className="font-display text-xl text-ink">{t('photo.heading')}</h2>
      <p className="mt-2 text-sm text-ink/80">{t('photo.body')}</p>
      <p className="mt-1 text-sm text-ink/65">{t('photo.rules')}</p>

      <div className="mt-5 flex flex-wrap items-center gap-5">
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rule bg-[#E9E3D7]">
          {draft ? (
            <img src={draft.url} alt={t('photo.preview')} className="h-full w-full object-cover" />
          ) : photo && ownFailed !== photo.url ? (
            <img src={photo.url} alt={t('photo.current')} onError={() => setOwnFailed(photo.url)} className="h-full w-full object-cover" />
          ) : (
            <Camera size={32} aria-hidden="true" className="text-ink/65" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p ref={statusRef} tabIndex={-1} role="status" className="text-sm text-ink focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#A8541F]">{preparing || upload.isPending ? t('photo.uploading') : draft ? t('photo.notSaved') : status}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {draft ? (
              <>
                <button type="button" className={primary} aria-disabled={busy} onClick={() => !busy && upload.mutate({ mimeType: draft.mimeType, base64: draft.base64 })}>
                  {upload.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  {t(upload.isPending ? 'photo.uploading' : 'photo.retry')}
                </button>
                <button type="button" className={secondary} disabled={busy} onClick={choose}>{t('photo.chooseAnother')}</button>
              </>
            ) : (
              <button type="button" className={photo ? secondary : primary} aria-disabled={busy} onClick={choose}>
                {preparing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
                {photo ? t('photo.chooseAnother') : t('photo.choose')}
              </button>
            )}
            {photo && !draft && !confirming && (
              <button ref={removeRef} type="button" className={secondary} onClick={() => setConfirming(true)}>{t('photo.remove')}</button>
            )}
          </div>
          {/* image/* lets a phone offer both the camera and the photo library. */}
          <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
        </div>
      </div>

      {confirming && (
        <div role="alertdialog" aria-labelledby="photo-remove-q" className="mt-4 rounded-xl border border-rule p-4">
          <p id="photo-remove-q" className="text-sm text-ink">{t('photo.remove.confirm')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primary} aria-disabled={remove.isPending} onClick={() => !remove.isPending && remove.mutate()}>{t('photo.remove.yes')}</button>
            <button type="button" className={secondary} autoFocus onClick={() => { setConfirming(false); requestAnimationFrame(() => removeRef.current?.focus()); }}>{t('photo.remove.no')}</button>
          </div>
        </div>
      )}

      {phoneClosed && !photo && !draft && <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">{t('photo.error.closed')}</p>}

      {(readError || upload.error || remove.error) && (isAgeRequired(upload.error) || isAgeRequired(remove.error) ? (
        <div className="mt-4">
          <AgeConfirmation onConfirmed={() => { upload.reset(); remove.reset(); }} />
        </div>
      ) : (
        <p role="alert" className="mt-4 text-sm font-medium text-[#8A4316]">
          {readError ? t('photo.error.read') : errorText(upload.error ?? remove.error)}
        </p>
      ))}
      <p className="mt-4 text-xs text-ink/65">{t('photo.privacy')}</p>
    </section>
  );
}
