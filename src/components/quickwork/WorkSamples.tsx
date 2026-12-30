// PDR-0067: the talent's own photos of finished work, on My availability.
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Loader2 } from 'lucide-react';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { ShowcaseButton, WorkPicture } from '@/components/quickwork/Showcase';
import { t, type CopyKey } from '@/copy';
import { documentJpeg } from '@/lib/pickedImage';
import { trpc } from '@/providers/trpc';

const CODES = ['WORK_NOT_AN_IMAGE', 'WORK_TOO_SMALL', 'WORK_TOO_LARGE', 'WORK_FULL', 'WORK_DAILY', 'QW_OFFER_CONTACT'];
const errorText = (error: { message: string }) => t((CODES.includes(error.message) ? `work.error.${error.message}` : 'work.error.generic') as CopyKey);
const MAX_PICK_BYTES = 25 * 1024 * 1024;
const wrong = 'text-sm font-medium text-[#8A4316]';

export function WorkSamples() {
  const utils = trpc.useUtils();
  const mine = trpc.showcase.mine.useQuery();
  const me = trpc.talent.getOwnProfile.useQuery();
  const [title, setTitle] = useState('');
  const [about, setAbout] = useState('');
  const [picture, setPicture] = useState<{ base64: string; url: string } | null>(null);
  const [reading, setReading] = useState(false);
  const [unreadable, setUnreadable] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const clear = () => { setTitle(''); setAbout(''); setPicture(null); setAttempted(false); setUnreadable(false); };
  const add = trpc.showcase.add.useMutation({ onSuccess: () => { clear(); void utils.showcase.mine.invalidate(); } });
  useEffect(() => { if (add.isSuccess) status.current?.focus(); }, [add.isSuccess]);
  const remove = trpc.showcase.remove.useMutation({ onSuccess: () => { setRemoving(null); add.reset(); heading.current?.focus(); }, onSettled: () => { void utils.showcase.mine.invalidate(); } });
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  async function onPick(event: React.ChangeEvent<HTMLInputElement>) {
    const field = event.target;
    const file = field.files?.[0];
    if (!file) return;
    setUnreadable(false);
    add.reset();
    setReading(true);
    try {
      if (file.size > MAX_PICK_BYTES) throw new Error('large');
      const base64 = await documentJpeg(file, 1600);
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      setPicture({ base64, url: URL.createObjectURL(new Blob([bytes], { type: 'image/jpeg' })) });
    } catch {
      setUnreadable(true);
    } finally {
      field.value = '';
      setReading(false);
    }
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (add.isPending || reading) return;
    setAttempted(true);
    if (!picture) { document.getElementById('work-choose')?.focus(); return; }
    if (title.trim().length < 2) { document.getElementById('work-title')?.focus(); return; }
    add.mutate({ title: title.trim(), about: about.trim() || undefined, mimeType: 'image/jpeg', base64: picture.base64 });
  }

  const max = mine.data?.max ?? 0;
  const full = Boolean(mine.data && mine.data.samples.length >= max);
  return (
    <section aria-labelledby="work-heading" className="rounded-2xl border border-rule p-5">
      <h2 id="work-heading" ref={heading} tabIndex={-1} className="font-display text-xl text-ink focus:outline-none">{t('work.heading')}</h2>
      {mine.isPending && <p role="status" className="mt-3 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>}
      {mine.isError && (
        <>
          <p role="alert" className={`mt-3 ${wrong}`}>{t('work.load.error')}</p>
          <button type="button" className={`${secondaryButton} mt-3`} onClick={() => void mine.refetch()}>{t('photo.retry')}</button>
        </>
      )}
      {mine.data && (
        <>
          <p className="mt-2 text-sm text-ink/80">{t('work.body', { max })}</p>
          {mine.data.samples.length > 0 && (
            <ul className="mt-5 divide-y divide-rule border-y border-rule">
              {mine.data.samples.map((sample) => (
                <li key={sample.id} className="flex gap-4 py-4">
                  <WorkPicture src={sample.thumbUrl} alt="" width={320} height={320} className="h-24 w-24 shrink-0 rounded-lg bg-ink/[0.04] object-cover" />
                  <div className="min-w-0 flex-1">
                    <h3 className="break-words font-medium text-ink">{sample.title}</h3>
                    <p className={`mt-1 text-sm ${sample.status === 'approved' ? 'text-[#0E5A47]' : 'text-ink/80'}`}>{t(`work.status.${sample.status}` as CopyKey, { note: sample.reviewNote ?? '' })}</p>
                    {removing === sample.id ? (
                      <div role="alertdialog" aria-labelledby={`work-remove-${sample.id}`} className="mt-2">
                        <p id={`work-remove-${sample.id}`} className="text-sm text-ink">{t('work.remove.confirm', { title: sample.title })}</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button type="button" className={primaryButton} aria-disabled={remove.isPending} onClick={() => !remove.isPending && remove.mutate({ id: sample.id })}>{t('work.remove.yes')}</button>
                          <button type="button" autoFocus className={secondaryButton} onClick={() => { setRemoving(null); requestAnimationFrame(() => document.getElementById(`work-rm-${sample.id}`)?.focus()); }}>{t('work.remove.no')}</button>
                        </div>
                        {remove.error && <p role="alert" className={`mt-2 ${wrong}`}>{errorText(remove.error)}</p>}
                      </div>
                    ) : (
                      <button id={`work-rm-${sample.id}`} type="button" className="mt-1 inline-flex min-h-11 items-center text-sm font-medium text-[#8A4316] underline underline-offset-4" aria-label={t('work.remove.label', { title: sample.title })} onClick={() => { remove.reset(); setRemoving(sample.id); }}>{t('work.remove')}</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
          {add.isSuccess && <p ref={status} tabIndex={-1} role="status" className="mt-4 text-sm text-[#0E5A47] focus:outline-none">{t('work.added')}</p>}
          {full ? <p className="mt-4 text-sm text-ink/80">{t('work.full', { max })}</p> : (
            <form noValidate onSubmit={submit} className="mt-5 space-y-4">
              <div className="text-sm text-ink/80">
                <p>{t('work.rules')}</p>
                <p className="mt-1">{t('work.noLinks')} {t('work.check')}</p>
              </div>
              {picture && <img src={picture.url} alt={t('work.photo.chosen')} className="max-h-72 w-full rounded-xl bg-ink/[0.04] object-contain" />}
              <div>
                <button id="work-choose" type="button" className={secondaryButton} aria-disabled={reading || add.isPending} aria-describedby={attempted && !picture ? 'work-photo-error' : undefined} onClick={() => !reading && !add.isPending && picker.current?.click()}>
                  {reading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus size={16} aria-hidden="true" />}
                  {t(picture ? 'work.photo.another' : 'work.photo')}
                </button>
                <input ref={picker} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={onPick} />
                {attempted && !picture && !unreadable && <p id="work-photo-error" className={`mt-1 ${wrong}`}>{t('work.photo.missing')}</p>}
                {unreadable && <p role="alert" className={`mt-1 ${wrong}`}>{t('work.error.WORK_NOT_AN_IMAGE')}</p>}
              </div>
              <div>
                <label htmlFor="work-title" className="block text-sm font-medium text-ink">{t('work.title')}</label>
                <input id="work-title" maxLength={80} aria-invalid={(attempted && title.trim().length < 2) || undefined} aria-describedby="work-title-help" className={`${fieldClass} mt-1`} value={title} onChange={(event) => setTitle(event.target.value)} />
                <p id="work-title-help" className={`mt-1 ${attempted && title.trim().length < 2 ? wrong : 'text-xs text-ink/65'}`}>{t(attempted && title.trim().length < 2 ? 'work.title.missing' : 'work.title.help')}</p>
              </div>
              <label className="block text-sm font-medium text-ink">{t('work.about')}
                <textarea rows={2} maxLength={300} className={`${fieldClass} mt-1`} value={about} onChange={(event) => setAbout(event.target.value)} />
              </label>
              <button type="submit" className={primaryButton} aria-disabled={add.isPending || reading}>
                {add.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t(add.isPending ? 'work.adding' : 'work.add')}
              </button>
            </form>
          )}
          {add.error && (isAgeRequired(add.error) ? <div className="mt-4"><AgeConfirmation onConfirmed={() => add.reset()} /></div> : <p role="alert" className={`mt-4 ${wrong}`}>{errorText(add.error)}</p>)}
          {me.data && <ShowcaseButton talentId={me.data.id} name={me.data.name} label={t('work.preview')} className="mt-5" />}
        </>
      )}
    </section>
  );
}
