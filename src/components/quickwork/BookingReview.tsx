// PDR-0067: the client's one review of a paid booking, and the talent's reply to it, on the booking itself.
import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { ReviewBody, SCALES } from '@/components/quickwork/Showcase';
import { t, type CopyKey } from '@/copy';
import { trpc } from '@/providers/trpc';

type Booking = inferRouterOutputs<AppRouter>['booking']['mine']['asClient'][number];
type Scale = (typeof SCALES)[number];
const CODES = ['REVIEW_NOT_PAID', 'REVIEW_DONE', 'REVIEW_UNAVAILABLE', 'QW_OFFER_CONTACT'];

function Failure({ error, reset }: { error: { message: string } | null; reset: () => void }) {
  if (!error) return null;
  if (isAgeRequired(error as never)) return <AgeConfirmation onConfirmed={reset} />;
  return <p role="alert" className="text-sm font-medium text-[#8A4316]">{t((CODES.includes(error.message) ? `review.error.${error.message}` : 'review.error.generic') as CopyKey)}</p>;
}

/** Five stars that are ordinary radio buttons: arrow keys work, and what each point means is always written. */
const Missing = () => <p className="text-sm font-medium text-[#8A4316]">{t('review.missing.one')}</p>;

function Points({ scale, value, missing, onChange }: { scale: Scale; value: number; missing: boolean; onChange: (points: number) => void }) {
  const name = useId();
  return (
    <fieldset data-missing={missing || undefined}>
      <legend className="text-sm font-medium text-ink">{t(`review.${scale}` as CopyKey)}</legend>
      {missing && <Missing />}
      <div className="mt-1 flex">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-lg has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#A8541F]">
            <input type="radio" name={name} className="sr-only" checked={value === n} onChange={() => onChange(n)} />
            <Star size={28} aria-hidden="true" className={n <= value ? 'fill-[#A8541F] text-[#A8541F]' : 'text-ink/65'} />
            <span className="sr-only">{t('review.points', { points: n, meaning: t(`review.${scale}.${n}` as CopyKey) })}</span>
          </label>
        ))}
      </div>
      <p aria-hidden="true" className="min-h-5 text-sm text-ink/80">{value > 0 && t('review.points', { points: value, meaning: t(`review.${scale}.${value}` as CopyKey) })}</p>
    </fieldset>
  );
}

function Choice<T extends string>({ legend, options, value, missing, onChange }: { legend: string; missing: boolean; options: readonly (readonly [T, string])[]; value: T | ''; onChange: (value: T) => void }) {
  const name = useId();
  return (
    <fieldset data-missing={missing || undefined}>
      <legend className="text-sm font-medium text-ink">{legend}</legend>
      {missing && <Missing />}
      <div className="mt-1 flex flex-wrap gap-x-5">
        {options.map(([key, label]) => (
          <label key={key} className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-ink">
            <input type="radio" name={name} className="h-5 w-5 accent-[#A8541F]" checked={value === key} onChange={() => onChange(key)} />{label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const STARTS = ['on_time', 'little_late', 'late'] as const;
const COMPLETIONS = ['fully', 'mostly', 'partly', 'not_done'] as const;

function ReviewForm({ booking, onClose, onSent }: { booking: Booking; onClose: () => void; onSent: () => void }) {
  const utils = trpc.useUtils();
  const give = trpc.reviews.give.useMutation({ onSuccess: async () => { void utils.quickwork.browseTalent.invalidate(); await utils.booking.mine.invalidate(); onSent(); } });
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.focus(); }, []);
  const [startedOn, setStartedOn] = useState<(typeof STARTS)[number] | ''>('');
  const [completion, setCompletion] = useState<(typeof COMPLETIONS)[number] | ''>('');
  const [points, setPoints] = useState<Record<Scale, number>>({ quality: 0, communication: 0, initiative: 0 });
  const [again, setAgain] = useState<'yes' | 'no' | ''>('');
  const [comment, setComment] = useState('');
  const [attempted, setAttempted] = useState(false);
  const incomplete = !startedOn || !completion || !again || SCALES.some((scale) => points[scale] === 0);
  const commentId = useId();
  const name = booking.otherName.split(' ')[0] ?? booking.otherName;
  return (
    <form
      ref={form}
      tabIndex={-1}
      noValidate
      aria-label={t('review.give')}
      className="scroll-mt-24 space-y-5 focus:outline-none"
      onSubmit={(event) => {
        event.preventDefault();
        if (give.isPending) return;
        setAttempted(true);
        if (!startedOn || !completion || !again || incomplete) {
          requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[data-missing] input')?.focus());
          return;
        }
        give.mutate({ bookingId: booking.id, startedOn, completion, ...points, bookAgain: again === 'yes', comment: comment.trim() || undefined });
      }}
    >
      <p className="text-sm text-ink/80">{t('review.give.why', { name })}</p>
      <Choice legend={t('review.start')} options={STARTS.map((key) => [key, t(`review.start.${key}` as CopyKey)] as const)} value={startedOn} missing={attempted && !startedOn} onChange={setStartedOn} />
      <Choice legend={t('review.completion')} options={COMPLETIONS.map((key) => [key, t(`review.completion.${key}` as CopyKey)] as const)} value={completion} missing={attempted && !completion} onChange={setCompletion} />
      {SCALES.map((scale) => <Points key={scale} scale={scale} value={points[scale]} missing={attempted && points[scale] === 0} onChange={(n) => setPoints((now) => ({ ...now, [scale]: n }))} />)}
      <Choice legend={t('review.again')} options={[['yes', t('review.yes')], ['no', t('review.no')]] as const} value={again} missing={attempted && !again} onChange={setAgain} />
      <div>
        <label htmlFor={commentId} className="block text-sm font-medium text-ink">{t('review.comment')}</label>
        <textarea id={commentId} rows={3} maxLength={600} aria-describedby={`${commentId}-help`} className={`${fieldClass} mt-1`} value={comment} onChange={(event) => setComment(event.target.value)} />
        <p id={`${commentId}-help`} className="mt-1 text-xs text-ink/65">{t('review.comment.help')}</p>
      </div>
      <p className="text-sm text-ink/80">{t('review.give.public', { name })}</p>
      {attempted && incomplete && <p role="alert" className="text-sm font-medium text-[#8A4316]">{t('review.missing')}</p>}
      <Failure error={give.error} reset={give.reset} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} aria-disabled={give.isPending}>{give.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t(give.isPending ? 'review.sending' : 'review.send')}</button>
        <button type="button" className={secondaryButton} onClick={onClose}>{t('review.cancel')}</button>
      </div>
    </form>
  );
}

/** The talent's one reply, or their request that Levav looks at the review. */
function Answer({ bookingId, kind, onClose }: { bookingId: string; kind: 'reply' | 'report'; onClose: () => void }) {
  const utils = trpc.useUtils();
  const options = { onSuccess: () => { void utils.booking.mine.invalidate(); onClose(); } };
  const reply = trpc.reviews.reply.useMutation(options);
  const report = trpc.reviews.report.useMutation(options);
  const [words, setWords] = useState('');
  const { isPending, error, reset } = kind === 'reply' ? reply : report;
  const min = kind === 'reply' ? 2 : 10;
  const ready = words.trim().length >= min;
  const [short, setShort] = useState(false);
  return (
    <form noValidate className="space-y-3" onSubmit={(event) => { event.preventDefault(); setShort(!ready); if (isPending || !ready) return; if (kind === 'reply') reply.mutate({ bookingId, reply: words.trim() }); else report.mutate({ bookingId, note: words.trim() }); }}>
      <label className="block text-sm font-medium text-ink">{t(`review.${kind}.label` as CopyKey)}
        <textarea autoFocus rows={3} maxLength={400} className={`${fieldClass} mt-1`} value={words} onChange={(event) => setWords(event.target.value)} />
      </label>
      {short && !ready && <p role="alert" className="text-sm font-medium text-[#8A4316]">{t('review.short', { min })}</p>}
      <Failure error={error} reset={reset} />
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} aria-disabled={isPending}>{t(`review.${kind}.send` as CopyKey)}</button>
        <button type="button" className={secondaryButton} onClick={onClose}>{t('review.cancel')}</button>
      </div>
    </form>
  );
}

export function BookingReview({ booking }: { booking: Booking }) {
  const [open, setOpen] = useState<'give' | 'reply' | 'report' | null>(null);
  const [sent, setSent] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(null); requestAnimationFrame(() => box.current?.focus()); };
  const { review, can } = booking;
  if (!review && !can.review) return null;
  return (
    <div ref={box} tabIndex={-1} className="mt-5 scroll-mt-24 border-t border-rule pt-5 focus:outline-none">
      {!review && (open === 'give' ? <ReviewForm booking={booking} onClose={close} onSent={() => { setSent(true); close(); requestAnimationFrame(() => box.current?.scrollIntoView({ block: 'start' })); }} /> : <button type="button" className={primaryButton} onClick={() => setOpen('give')}>{t('review.give')}</button>)}
      <p role="status" className={sent ? 'mb-3 text-sm font-medium text-[#0E5A47]' : 'sr-only'}>{sent && t('review.done')}</p>
      {review && (
        <>
          <h4 className="font-display text-lg text-ink">{t(booking.role === 'client' ? 'review.sent' : 'review.received')}</h4>
          {review.removed && <p className="mt-2 text-sm font-medium text-ink">{t('review.removed', { note: review.decisionNote ?? '' })}</p>}
          <ReviewBody review={review} />
          {review.reply && <div className="mt-3 border-l-2 border-rule pl-3 text-sm"><p className="font-medium text-ink">{t('review.reply')}</p><p className="mt-1 whitespace-pre-line break-words text-ink/80">{review.reply}</p></div>}
          {review.reported && !review.removed && <p className="mt-3 text-sm text-ink/80">{review.decided ? t('review.kept', { note: review.decisionNote ?? '' }) : t('review.reported')}</p>}
          {(open === 'reply' || open === 'report') ? <div className="mt-4"><Answer key={open} bookingId={booking.id} kind={open} onClose={close} /></div> : (can.reply || can.report) && (
            <div className="mt-4 flex flex-wrap gap-2">
              {can.reply && <button type="button" className={secondaryButton} onClick={() => setOpen('reply')}>{t('review.reply')}</button>}
              {can.report && <button type="button" className={secondaryButton} onClick={() => setOpen('report')}>{t('review.report')}</button>}
            </div>
          )}
        </>
      )}
    </div>
  );
}
