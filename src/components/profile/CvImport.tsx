// PDR-0026: upload a CV, get back a draft. The draft is only a suggestion:
// the profile page fills empty fields and lists entries to check one by one.
import { useRef, useState, type ChangeEvent } from 'react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { FileUp, Loader2 } from 'lucide-react';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';

export type CvDraft = inferRouterOutputs<AppRouter>['cvImport']['read'];

const MIME_BY_EXTENSION: Record<string, 'application/pdf' | 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' | 'text/plain'> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  txt: 'text/plain',
};

function readAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.readAsDataURL(file);
  });
}

function messageFor(error: unknown): string {
  const code = (error as { message?: string } | null)?.message ?? '';
  const key = `cvImport.error.${code}` as CopyKey;
  try {
    const text = t(key);
    if (text && text !== key) return text;
  } catch {
    /* unknown code */
  }
  return t('global.error.generic.title');
}

export function CvImport({ onDraft }: { onDraft: (draft: CvDraft) => void }) {
  const status = trpc.cvImport.status.useQuery(undefined, { retry: false, staleTime: 60_000 });
  const read = trpc.cvImport.read.useMutation({
    onSuccess: (draft) => {
      onDraft(draft);
      void status.refetch();
    },
    onError: () => void status.refetch(),
  });
  const input = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  // Only offered when the server has the reader switched on (PDR-0025).
  if (!status.data?.available) return null;
  const remaining = status.data.remainingToday;

  const onFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setLocalError(null);
    read.reset();
    const mimeType = MIME_BY_EXTENSION[file.name.split('.').pop()?.toLowerCase() ?? ''];
    if (!mimeType) return setLocalError(t('cvImport.error.CV_WRONG_TYPE'));
    if (file.size > status.data!.maxBytes) return setLocalError(t('cvImport.error.CV_TOO_LARGE'));
    try {
      read.mutate({ mimeType, base64: await readAsBase64(file) });
    } catch {
      setLocalError(t('cvImport.error.CV_UNREADABLE'));
    }
  };

  const error = localError ?? (read.isError ? messageFor(read.error) : null);

  return (
    <section aria-labelledby="cv-import-title" className="rounded-2xl border border-copper/30 bg-white p-5 sm:p-6">
      <h2 id="cv-import-title" className="font-display text-2xl text-ink">{t('cvImport.title')}</h2>
      <p className="mt-2 max-w-xl text-sm leading-relaxed text-ink/75">{t('cvImport.body')}</p>

      <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
        <input
          ref={input}
          id="cv-import-file"
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="sr-only"
          onChange={(event) => void onFile(event)}
          disabled={read.isPending || remaining === 0}
          aria-describedby="cv-import-hint"
        />
        <button
          type="button"
          className="btn-copper inline-flex min-h-11 items-center gap-2 px-6 py-2.5 text-sm disabled:opacity-60"
          onClick={() => input.current?.click()}
          disabled={read.isPending || remaining === 0}
        >
          {read.isPending ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <FileUp size={16} aria-hidden="true" />}
          {read.isPending ? t('cvImport.reading') : t('cvImport.choose')}
        </button>
        <p id="cv-import-hint" className="text-xs text-ink/65">
          {t('cvImport.hint')}{' '}
          {remaining === 0
            ? t('cvImport.remaining.none')
            : remaining === 1 ? t('cvImport.remaining.one') : t('cvImport.remaining', { count: remaining })}
        </p>
      </div>

      <div aria-live="polite">
        {read.isSuccess && <p className="mt-4 text-sm font-medium text-malachite">{t('cvImport.done')}</p>}
        {error && <p role="alert" className="mt-4 rounded-xl border border-red-400/40 bg-red-400/[0.06] px-4 py-3 text-sm text-red-800">{error}</p>}
      </div>
    </section>
  );
}
