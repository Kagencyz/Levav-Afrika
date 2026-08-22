import { useEffect, useId, useState } from 'react';
import { Camera, Image as ImageIcon, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { t } from '@/copy';
import { trpc } from '@/providers/trpc';

type ImageKind = 'photo' | 'cover';

const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;

function canvasBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Image encoding failed')), type, quality);
  });
}

/** Resize before base64 encoding so the Vercel request remains small. */
export async function prepareProfileImage(file: File, kind: ImageKind) {
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') throw new Error('wrong-type');
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('wrong-type'));
      image.src = objectUrl;
    });

    const maxWidth = kind === 'photo' ? 768 : 1600;
    const maxHeight = kind === 'photo' ? 768 : 900;
    const scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('encode-failed');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    // JPEG output removes EXIF and produces a compact web asset. Start at a
    // readable quality and step down only when the encoded request would be
    // too large for the serverless function body limit.
    let quality = 0.86;
    let blob = await canvasBlob(canvas, 'image/jpeg', quality);
    while (blob.size > MAX_UPLOAD_BYTES && quality > 0.5) {
      quality -= 0.08;
      blob = await canvasBlob(canvas, 'image/jpeg', quality);
    }
    if (blob.size > MAX_UPLOAD_BYTES) throw new Error('too-large');
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('encode-failed'));
      reader.readAsDataURL(blob);
    });
    return { contentType: 'image/jpeg' as const, base64: dataUrl.slice(dataUrl.indexOf(',') + 1) };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

type ImageSource = { url: string; width: number };

export function profileImageStatus(kind: ImageKind, failedToLoad: boolean) {
  if (failedToLoad) return t('profile.image.loadfailed');
  return kind === 'photo' ? t('profile.photo.empty') : t('profile.cover.empty');
}

function Uploader({ kind, currentUrl, sources }: { kind: ImageKind; currentUrl: string | null | undefined; sources?: ImageSource[] }) {
  const id = useId();
  const utils = trpc.useUtils();
  const upload = trpc.talent.uploadImage.useMutation();
  const [failedToLoad, setFailedToLoad] = useState(false);
  const [localUrl, setLocalUrl] = useState(currentUrl ?? null);

  useEffect(() => {
    setLocalUrl(currentUrl ?? null);
    setFailedToLoad(false);
  }, [currentUrl]);

  const label = kind === 'photo' ? t('profile.photo.action') : t('profile.cover.action');
  const status = profileImageStatus(kind, failedToLoad);

  const choose = async (file?: File) => {
    if (!file || upload.isPending) return;
    try {
      const prepared = await prepareProfileImage(file, kind);
      await upload.mutateAsync({ kind, ...prepared });
      await utils.talent.getOwnProfile.invalidate();
      setFailedToLoad(false);
    } catch (error) {
      const reason = error instanceof Error ? error.message : '';
      toast.error(reason === 'wrong-type'
        ? t('profile.image.wrongtype')
        : reason === 'too-large'
          ? t('profile.image.toolarge', { limit: '3 MB' })
          : t('profile.image.failed'));
    }
  };

  return (
    <section className="min-w-0 rounded-2xl border border-border bg-card p-4">
      <div className={kind === 'photo' ? 'mx-auto h-32 w-32 overflow-hidden rounded-2xl bg-muted' : 'h-36 w-full overflow-hidden rounded-xl bg-muted'}>
        {localUrl && !failedToLoad ? (
          <img
            src={localUrl}
            srcSet={sources?.map((source) => `${source.url} ${source.width}w`).join(', ')}
            sizes={kind === 'photo' ? '128px' : '(max-width: 640px) 100vw, 50vw'}
            alt=""
            width={kind === 'photo' ? 768 : 1600}
            height={kind === 'photo' ? 768 : 900}
            loading="lazy"
            onError={() => setFailedToLoad(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-3 text-center text-xs text-muted-foreground">
            {kind === 'photo' ? <Camera className="h-6 w-6" aria-hidden /> : <ImageIcon className="h-6 w-6" aria-hidden />}
            <span>{status}</span>
            {failedToLoad ? (
              <button
                type="button"
                onClick={() => setFailedToLoad(false)}
                className="min-h-10 rounded-lg border border-border px-3 font-medium text-foreground hover:border-primary"
              >
                {t('global.action.retry')}
              </button>
            ) : null}
          </div>
        )}
      </div>
      <label htmlFor={id} className="mt-3 flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-border px-4 text-sm font-semibold text-foreground hover:border-primary focus-within:ring-2 focus-within:ring-primary">
        {upload.isPending ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />{t('profile.image.uploading')}</> : label}
      </label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png"
        disabled={upload.isPending}
        className="sr-only"
        onChange={(event) => {
          void choose(event.target.files?.[0]);
          event.currentTarget.value = '';
        }}
      />
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{t('profile.image.exif.notice')}</p>
    </section>
  );
}

export function ProfileImageUploader({ photoUrl, coverImageUrl, photoSources, coverImageSources }: { photoUrl?: string | null; coverImageUrl?: string | null; photoSources?: ImageSource[]; coverImageSources?: ImageSource[] }) {
  return (
    <div className="grid min-w-0 gap-4 sm:grid-cols-2">
      <Uploader kind="photo" currentUrl={photoUrl} sources={photoSources} />
      <Uploader kind="cover" currentUrl={coverImageUrl} sources={coverImageSources} />
    </div>
  );
}
