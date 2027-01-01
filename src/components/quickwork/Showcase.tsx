// PDR-0067: what a client sees before hiring. Ratings come from paid bookings only, and always with how many.
import { useRef, useState } from 'react';
import { Loader2, Star } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { formatDate, secondaryButton } from '@/components/jobs/jobUi';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { kindOf, rateLabel } from '@/lib/quickworkText';
import { t, type CopyKey } from '@/copy';
import { trpc } from '@/providers/trpc';

type Card = inferRouterOutputs<AppRouter>['quickwork']['browseTalent']['items'][number];
type Shown = inferRouterOutputs<AppRouter>['showcase']['ofTalent']['reviews'][number];
export type ReviewAnswers = Pick<Shown, 'startedOn' | 'completion' | 'quality' | 'communication' | 'initiative' | 'bookAgain' | 'comment'>;
export const SCALES = ['quality', 'communication', 'initiative'] as const;

const counted = (key: string, count: number) => t((count === 1 ? `${key}.one` : key) as CopyKey, { count });

/** Decoration only: the number is always written beside it. */
export function Stars({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={size} className={n <= Math.round(value) ? 'fill-[#A8541F] text-[#A8541F]' : 'text-ink/40'} />)}
    </span>
  );
}

export function RatingLine({ standing }: { standing: Card['standing'] }) {
  const { rating, reviews, jobs } = standing;
  return (
    <div className="mt-2 text-sm text-ink">
      {rating === null
        ? <p>{jobs === 0 ? t('quickwork.card.new') : t('rating.none')}</p>
        : <p className="flex flex-wrap items-center gap-x-2"><Stars value={rating} /><span className="font-semibold">{t('rating.line', { rating: rating.toFixed(1) })}</span><span className="text-ink/80">{counted('rating.count', reviews)}</span></p>}
      {jobs > 0 && <p className="text-ink/80">{counted('rating.jobs', jobs)}</p>}
    </div>
  );
}

/** A picture that fails to load leaves its words, never a broken frame. */
export function WorkPicture({ src, alt, className, width, height }: { src: string; alt: string; className: string; width?: number; height?: number }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <span className={`${className} flex items-center justify-center p-2 text-center text-xs text-ink/80`}>{alt}</span>;
  return <img src={src} alt={alt} width={width} height={height} loading="lazy" decoding="async" onError={() => setFailed(true)} className={className} />;
}

export function CardSamples({ samples }: { samples: Card['samples'] }) {
  if (samples.length === 0) return null;
  return (
    <ul className="mt-4 grid grid-cols-3 gap-2" aria-label={t('show.card.samples')}>
      {samples.map((sample) => <li key={sample.id}><WorkPicture src={sample.thumbUrl} alt={sample.title} width={320} height={320} className="aspect-square w-full rounded-lg bg-ink/[0.04] object-cover" /></li>)}
    </ul>
  );
}

export function ReviewBody({ review }: { review: ReviewAnswers }) {
  return (
    <>
      <dl className="mt-3 space-y-2 text-sm">
        {SCALES.map((scale) => (
          <div key={scale}>
            <dt className="font-medium text-ink">{t(`review.${scale}` as CopyKey)}</dt>
            <dd className="flex flex-wrap items-center gap-x-2 text-ink/80"><Stars value={review[scale]} size={14} />{t('review.points', { points: review[scale], meaning: t(`review.${scale}.${review[scale]}` as CopyKey) })}</dd>
          </div>
        ))}
        <div><dt className="font-medium text-ink">{t('review.start')}</dt><dd className="text-ink/80">{t(`review.start.${review.startedOn}` as CopyKey)}</dd></div>
        <div><dt className="font-medium text-ink">{t('review.completion')}</dt><dd className="text-ink/80">{t(`review.completion.${review.completion}` as CopyKey)}</dd></div>
      </dl>
      <p className="mt-3 text-sm font-medium text-ink">{t(review.bookAgain ? 'review.again.yes' : 'review.again.no')}</p>
      {review.comment && <p className="mt-2 whitespace-pre-line break-words text-base text-ink">{review.comment}</p>}
    </>
  );
}

function ShowcaseBody({ talentId, first }: { talentId: string; first: string }) {
  // Always asked again on opening, so a talent who has just paused or saved their card is not told the old state.
  const showcase = trpc.showcase.ofTalent.useQuery({ talentId }, { staleTime: 0 });
  if (showcase.isPending || (showcase.data?.hidden && showcase.isFetching)) return <p role="status" className="mt-6 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (showcase.isError) return (
    <div className="mt-6 pb-8">
      <p role="alert" className="text-sm font-medium text-[#8A4316]">{t('work.load.error')}</p>
      <button type="button" className={`${secondaryButton} mt-3`} onClick={() => void showcase.refetch()}>{t('photo.retry')}</button>
    </div>
  );
  const { samples, reviews, standing, card, hidden } = showcase.data;
  const place = card && [...new Set([card.town, card.province])].filter(Boolean).join(', ');
  return (
    <div className="space-y-10 pb-8">
      <div className="mt-3">
        {hidden && <p className="mb-5 border-l-2 border-[#A8541F] pl-3 text-sm font-medium text-ink">{t(`show.hidden.${hidden}` as CopyKey)}{['none', 'paused', 'ended'].includes(hidden) && ` ${t('show.hidden.still')}`}</p>}
        <div className="flex items-start gap-4">
          <PersonPhoto name={showcase.data.name} photoUrl={showcase.data.photoUrl} size="xl" />
          <div className="min-w-0">
            {showcase.data.verified && <p className="inline-flex items-center gap-1 text-sm font-medium text-[#0E5A47]"><CheckedSeal size={22} />{t('quickwork.card.verified')}</p>}
            {card && <p className="mt-1 break-words text-sm font-medium text-ink/80">{kindOf(card)}</p>}
            <RatingLine standing={standing} />
          </div>
        </div>
        {standing.rating !== null && <p className="mt-2 text-xs text-ink/65">{t('rating.how')}</p>}
        {card && (
          <>
            <p className="mt-4 break-words text-base text-ink">{card.offer}</p>
            <p className="mt-2 text-sm font-semibold text-ink">{rateLabel(card.rateNgwee, card.rateUnit)}</p>
            <p className="mt-1 text-sm text-ink/80">{[place, card.onSite && t('quickwork.card.onSite'), card.remote && t('quickwork.card.remote')].filter(Boolean).join(' · ')}</p>
          </>
        )}
      </div>
      <section aria-labelledby="show-work">
        <h3 id="show-work" className="font-display text-xl text-ink">{t('show.work')}</h3>
        {samples.length === 0 ? <p className="mt-2 text-sm text-ink/80">{t('show.work.none', { name: first })}</p> : (
          <>
            <p className="mt-1 text-sm text-ink/80">{t('show.work.note', { name: first })}</p>
            <ul className="mt-4 grid gap-6 sm:grid-cols-2">
              {samples.map((sample) => (
                <li key={sample.id}>
                  <WorkPicture src={sample.url} alt={sample.title} className="max-h-[70vh] min-h-40 w-full rounded-xl bg-ink/[0.04] object-contain" />
                  <h4 className="mt-2 break-words font-medium text-ink">{sample.title}</h4>
                  {sample.about && <p className="mt-1 whitespace-pre-line break-words text-sm text-ink/80">{sample.about}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      <section aria-labelledby="show-reviews">
        <h3 id="show-reviews" className="font-display text-xl text-ink">{t('show.reviews')}</h3>
        <p className="mt-1 text-sm text-ink/80">{t('show.intro')}</p>
        {reviews.length === 0 ? <p className="mt-2 text-sm text-ink/80">{t('show.reviews.none')}</p> : (
          <>
          {standing.reviews > reviews.length && <p className="mt-1 text-sm text-ink/80">{t('show.reviews.latest', { shown: reviews.length, count: standing.reviews })}</p>}
          <ul className="mt-2 divide-y divide-rule">
            {reviews.map((review) => (
              <li key={review.id} className="py-5">
                <p className="text-sm text-ink/65">{t(review.hours === 1 ? 'review.meta.one' : 'review.meta', { hours: review.hours, date: formatDate(review.createdAt) })}</p>
                <ReviewBody review={review} />
                {review.reply && <div className="mt-3 border-l-2 border-rule pl-3 text-sm"><p className="font-medium text-ink">{t('review.reply.from', { name: first })}</p><p className="mt-1 whitespace-pre-line break-words text-ink/80">{review.reply}</p></div>}
              </li>
            ))}
          </ul>
          </>
        )}
      </section>
    </div>
  );
}

export function ShowcaseButton({ talentId, name, className = '', label }: { talentId: string; name: string; className?: string; label?: string }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = name.split(' ')[0] ?? name;
  return (
    <>
      <button ref={trigger} type="button" className={`${secondaryButton} ${className}`} onClick={() => setOpen(true)}>
        {label ?? <>{t('show.open')}<span className="sr-only">: {name}</span></>}
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[92vh] overflow-y-auto bg-paper px-4 pt-6 sm:mx-auto sm:max-w-3xl sm:rounded-t-2xl sm:px-8"
          onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}
        >
          <SheetHeader className="p-0 pr-14 text-left">
            <SheetTitle className="font-display text-2xl text-ink">{name}</SheetTitle>
            <SheetDescription className="sr-only">{t('show.heading', { name })}</SheetDescription>
          </SheetHeader>
          <ShowcaseBody talentId={talentId} first={first} />
        </SheetContent>
      </Sheet>
    </>
  );
}
