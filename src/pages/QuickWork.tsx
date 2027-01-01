// PDR-0033: QuickWork. Talent cards, availability, tasks and (PDR-0036) bookings.
// "Capable and available. Not idle." Payment through Levav arrives with Lenco; until then
// clients pay talent directly and both confirm it.
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BriefcaseBusiness, Clock, Loader2, MapPin, Plus, Trash2, Wallet } from 'lucide-react';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { JOB_CATEGORIES, ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { PICTURES } from '@/assets/people';
import { Photo } from '@/components/brand/Photo';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { trpc } from '@/providers/trpc';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { PhotoUpload } from '@/components/profile/PhotoUpload';
import { BookButton, Bookings } from '@/components/quickwork/Booking';
import { useBookingsWaiting, useTasksWithOffers } from '@/hooks/useQuickworkWaiting';
import { CardSamples, RatingLine, ShowcaseButton } from '@/components/quickwork/Showcase';
import { WorkSamples } from '@/components/quickwork/WorkSamples';
import { MyOffers, OfferOnTask, OffersOnTask } from '@/components/quickwork/Offers';
import { t, type CopyKey } from '@/copy';
import { checkListing, checkTask, firstError, lusakaToday, type FieldErrors, type ListingField, type TaskField } from '@/lib/quickworkForm';
import { Chip, PageShell, StateMessage, fieldClass, formatDate, label, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Outputs = inferRouterOutputs<AppRouter>['quickwork'];
type Inputs = inferRouterInputs<AppRouter>['quickwork'];
type Card = Outputs['browseTalent']['items'][number];
type Task = Outputs['browseTasks']['items'][number];
type Window = { day: (typeof DAYS)[number]; from: string; to: string };
type Tab = 'talent' | 'post' | 'mine' | 'tasks' | 'bookings';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const UNITS = ['hour', 'day', 'job'] as const;
const wholeKwacha = new Intl.NumberFormat('en-ZM', { maximumFractionDigits: 0 });
const kwachaNgwee = new Intl.NumberFormat('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** K1,200 or K1,200.50: whole kwacha without decimals, otherwise always two. */
const money = (ngwee: number) => (ngwee % 100 === 0 ? wholeKwacha : kwachaNgwee).format(ngwee / 100);
const rateLabel = (ngwee: number, unit: (typeof UNITS)[number]) => t(`quickwork.rate.${unit}` as CopyKey, { amount: money(ngwee) });
const windowLabel = (window: { day: string; from: string; to: string }) => `${t(`quickwork.day.${window.day}` as CopyKey)} ${window.from}–${window.to}`;

/** The type of work, or the person's own words for it when the type is "other". */
const kindOf = (row: { category: string; categoryDetail: string | null }) => (row.category === 'other' && row.categoryDetail) || label('jobs.category', row.category);

/** Only approved copy reaches the member. */
function quickworkError(error: { message?: string; data?: { code?: string } | null } | null | undefined): string | null {
  if (!error) return null;
  const message = error.message ?? '';
  if (message === 'AGE_CONFIRMATION_REQUIRED') return t('age.title');
  if (message === 'QW_OFFER_CONTACT') return t('booking.error.QW_OFFER_CONTACT');
  if (message === 'QW_TASK_MIN') return t('quickwork.error.QW_TASK_MIN');
  if (message === 'QW_TOO_MANY_TASKS') return t('quickwork.error.QW_TOO_MANY_TASKS');
  if (['QW_NEEDS_PROFILE', 'QW_NEEDS_VETTING', 'PLEDGE_REQUIRED'].includes(message)) return t(`quickwork.standing.${message}` as CopyKey);
  if (error.data?.code === 'BAD_REQUEST') return t('quickwork.error.invalid');
  return t('global.error.generic.title');
}

/** Inline message under a field the client checks flagged. Text, not colour alone, carries the error. */
function FieldError({ id, error }: { id: string; error?: CopyKey }) {
  return error ? <span id={id} className="mt-1 block text-sm font-medium text-[#8A4316]">{t(error)}</span> : null;
}

/** id, aria-invalid and aria-describedby for a checked field, keeping any help text it already points at. */
function fieldA11y<K extends string>(prefix: string, key: K, errors: FieldErrors<K>, help?: string) {
  const error = errors[key];
  const describedBy = [help, error ? `${prefix}-${key}-error` : undefined].filter(Boolean).join(' ');
  return { id: `${prefix}-${key}`, 'aria-invalid': error ? (true as const) : undefined, 'aria-describedby': describedBy || undefined };
}

const invalidClass = 'aria-[invalid=true]:border-[#8A4316] aria-[invalid=true]:border-2';

function FormSummary({ show }: { show: boolean }) {
  return show ? <p role="alert" className="text-sm font-medium text-[#8A4316]">{t('quickwork.field.summary')}</p> : null;
}

const LISTING_ORDER: readonly ListingField[] = ['offer', 'categoryDetail', 'skills', ...Array.from({ length: 14 }, (_, n) => `window${n}` as ListingField), 'availableFrom', 'availableUntil', 'rate', 'minHours', 'maxHours', 'where', 'province'];
const TASK_ORDER: readonly TaskField[] = ['title', 'details', 'doneMeans', 'categoryDetail', 'province', 'startsOn', 'hours', 'budget'];

function ErrorText({ error }: { error: Parameters<typeof quickworkError>[0] }) {
  const text = quickworkError(error);
  return text ? <p role="alert" className="mt-3 text-sm text-red-800">{text}</p> : null;
}

function Filters({ value, onChange }: { value: Inputs['browseTalent']; onChange: (next: Inputs['browseTalent']) => void }) {
  // Typing searches once the person pauses, not on every letter.
  const [work, setWork] = useState(value.work ?? '');
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  useEffect(() => {
    const wanted = work.trim() || undefined;
    if (wanted === latest.current.value.work) return;
    const timer = setTimeout(() => latest.current.onChange({ ...latest.current.value, page: 1, work: wanted }), 400);
    return () => clearTimeout(timer);
  }, [work]);
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-sm text-ink">
        <span className="font-medium">{t('quickwork.filter.category')}</span>
        <select className={`${fieldClass} mt-1`} value={value.category ?? ''} onChange={(event) => { setWork(''); onChange({ ...value, page: 1, work: undefined, category: (event.target.value || undefined) as never }); }}>
          <option value="">{t('quickwork.filter.any')}</option>
          {JOB_CATEGORIES.map((category) => <option key={category} value={category}>{label('jobs.category', category)}</option>)}
        </select>
      </label>
      {value.category === 'other' && (
        <label className="block text-sm text-ink sm:order-last sm:col-span-3">
          <span className="font-medium">{t('quickwork.filter.work')}</span>
          <input type="text" enterKeyHint="search" maxLength={60} aria-describedby="qw-work-help" className={`${fieldClass} mt-1`} value={work} onChange={(event) => setWork(event.target.value)} />
          <span id="qw-work-help" className="mt-1 block text-ink/65">{t('quickwork.filter.work.help')}</span>
        </label>
      )}
      <label className="block text-sm text-ink">
        <span className="font-medium">{t('quickwork.filter.province')}</span>
        <select className={`${fieldClass} mt-1`} value={value.province ?? ''} onChange={(event) => onChange({ ...value, page: 1, province: (event.target.value || undefined) as never })}>
          <option value="">{t('quickwork.filter.any')}</option>
          {ZAMBIA_PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
        </select>
      </label>
      <label className="flex min-h-11 items-center gap-3 self-end text-sm font-medium text-ink">
        <input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={Boolean(value.remote)} onChange={(event) => onChange({ ...value, page: 1, remote: event.target.checked || undefined })} />
        {t('quickwork.filter.remote')}
      </label>
    </div>
  );
}

function TalentCard({ card }: { card: Card }) {
  const place = [card.town, card.province].filter(Boolean).join(', ');
  return (
    <article aria-label={card.name} className="flex h-full flex-col rounded-2xl border border-rule bg-paper">
      <div className="h-2 rounded-t-2xl bg-[#0E5A47]" aria-hidden="true" />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start gap-4">
          <PersonPhoto name={card.name} photoUrl={card.photoUrl} size="xl" />
          <div className="min-w-0">
            <h3 className="break-words font-display text-lg leading-tight text-ink">{card.name}</h3>
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-[#0E5A47]">
              <CheckedSeal size={22} />
              {t('quickwork.card.verified')}
            </p>
            {card.roleName && <p className="text-sm text-ink/65">{card.roleName}</p>}
            <RatingLine standing={card.standing} />
          </div>
        </div>
        <p className="mt-4 break-words text-sm font-medium text-ink/80">{kindOf(card)}</p>
        <p className="mt-1 text-base text-ink">{card.offer}</p>
        <CardSamples samples={card.samples} />
        {card.skills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('quickwork.listing.skills')}>
            {card.skills.map((skill) => <li key={skill} className="rounded-full border border-rule px-3 py-1 text-xs text-ink/80">{skill}</li>)}
          </ul>
        )}
        <dl className="mt-4 grid grid-cols-2 divide-x divide-rule rounded-xl bg-ink/[0.03] py-3 text-center">
          <div className="px-2">
            <dt className="sr-only">{t('quickwork.listing.rate')}</dt>
            <dd className="text-sm font-semibold text-ink">{rateLabel(card.rateNgwee, card.rateUnit)}</dd>
          </div>
          <div className="px-2">
            <dt className="sr-only">{t('quickwork.listing.where')}</dt>
            <dd className="text-sm text-ink">{[card.onSite && t('quickwork.card.onSite'), card.remote && t('quickwork.card.remote')].filter(Boolean).join(' · ')}</dd>
          </div>
        </dl>
        <div className="mt-4 space-y-1 text-sm text-ink/80">
          {place && (
            <p className="flex items-center gap-2"><MapPin size={15} aria-hidden="true" className="shrink-0 text-ink/65" />{place}</p>
          )}
          <p className="flex items-start gap-2">
            <Clock size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-ink/65" />
            <span>
              <span className="sr-only">{t('quickwork.card.free')}: </span>
              {card.windows.map(windowLabel).join(' · ')}
            </span>
          </p>
          {(card.availableFrom || card.availableUntil) && (
            <p className="pl-6 text-ink/65">
              {[card.availableFrom && t('quickwork.card.from', { date: formatDate(card.availableFrom) }), card.availableUntil && t('quickwork.card.until', { date: formatDate(card.availableUntil) })].filter(Boolean).join(' · ')}
            </p>
          )}
          {card.minHours && card.maxHours && <p className="pl-6 text-ink/65">{t('quickwork.card.hours', { min: card.minHours, max: card.maxHours })}</p>}
        </div>
        <div className="mt-auto">
          <ShowcaseButton talentId={card.talentId} name={card.name} className="mt-5 w-full" />
          <BookButton card={card} />
        </div>
      </div>
    </article>
  );
}

function FindTalent() {
  const [filters, setFilters] = useState<Inputs['browseTalent']>({ page: 1 });
  const cards = trpc.quickwork.browseTalent.useQuery(filters, { placeholderData: (previous) => previous });
  const data = cards.data;
  return (
    <section aria-labelledby="qw-talent">
      <h2 id="qw-talent" className="sr-only">{t('quickwork.tab.talent')}</h2>
      <Filters value={filters} onChange={setFilters} />
      {cards.isPending ? (
        <p role="status" className="mt-8 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>
      ) : cards.isError ? (
        <ErrorText error={cards.error} />
      ) : data && data.total === 0 ? (
        <div className="mt-8"><StateMessage title={t('quickwork.empty.talent')} /></div>
      ) : data ? (
        <>
          <p role="status" className="mt-6 text-sm text-ink/65">{data.total === 1 ? t('quickwork.count.one') : t('quickwork.count', { count: data.total })}</p>
          <ul className="flow-list mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {data.items.map((card) => <li key={card.id}><TalentCard card={card} /></li>)}
          </ul>
          {data.page * data.pageSize < data.total && (
            <button type="button" className={`${secondaryButton} mt-6`} onClick={() => setFilters({ ...filters, page: (filters.page ?? 1) + 1 })}>{t('quickwork.more')}</button>
          )}
        </>
      ) : null}
    </section>
  );
}

const standingLink: Record<string, string> = {
  QW_NEEDS_PROFILE: '/profile/create',
  QW_NEEDS_VETTING: '/profile/create',
  PLEDGE_REQUIRED: '/pledge?next=%2Fquickwork%3Ftab%3Dmine',
};

function Standing({ reason }: { reason: string }) {
  return (
    <StateMessage
      title={t(`quickwork.standing.${reason}` as CopyKey)}
      action={<Link to={standingLink[reason] ?? '/profile/create'} className={primaryButton}>{t(`quickwork.standing.${reason}.action` as CopyKey)}</Link>}
    />
  );
}

function MyAvailability() {
  const utils = trpc.useUtils();
  const mine = trpc.quickwork.myListing.useQuery();
  if (mine.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (mine.isError) return <ErrorText error={mine.error} />;
  if (!mine.data.eligible) return <Standing reason={mine.data.reason!} />;
  return (
    <div className="max-w-2xl space-y-8">
      <PhotoUpload />
      <WorkSamples />
      <ListingForm listing={mine.data.listing} onSaved={() => void utils.quickwork.myListing.invalidate()} />
    </div>
  );
}

function ListingForm({ listing, onSaved }: { listing: Outputs['myListing']['listing']; onSaved: () => void }) {
  const [offer, setOffer] = useState(listing?.offer ?? '');
  const [category, setCategory] = useState<string>(listing?.category ?? 'administration');
  const [categoryDetail, setCategoryDetail] = useState(listing?.categoryDetail ?? '');
  const [skills, setSkills] = useState((listing?.skills ?? []).join(', '));
  const [windows, setWindows] = useState<Window[]>((listing?.windows as Window[] | undefined) ?? [{ day: 'sat', from: '09:00', to: '13:00' }]);
  const [availableFrom, setAvailableFrom] = useState(listing?.availableFrom ?? '');
  const [availableUntil, setAvailableUntil] = useState(listing?.availableUntil ?? '');
  const [rate, setRate] = useState(listing ? String(listing.rateNgwee / 100) : '');
  const [rateUnit, setRateUnit] = useState<(typeof UNITS)[number]>(listing?.rateUnit ?? 'hour');
  const [minHours, setMinHours] = useState(listing?.minHours ? String(listing.minHours) : '');
  const [maxHours, setMaxHours] = useState(listing?.maxHours ? String(listing.maxHours) : '');
  const [onSite, setOnSite] = useState(listing?.onSite ?? true);
  const [remote, setRemote] = useState(listing?.remote ?? false);
  const [province, setProvince] = useState(listing?.province ?? '');
  const [town, setTown] = useState(listing?.town ?? '');
  const save = trpc.quickwork.saveListing.useMutation({ onSuccess: onSaved });
  const [attempted, setAttempted] = useState(false);
  const errors = attempted ? checkListing({ offer, category, categoryDetail, skills, rate, minHours, maxHours, availableFrom, availableUntil, onSite, remote, province, windows }) : {};
  const hasErrors = Object.keys(errors).length > 0;
  const a11y = (key: ListingField, help?: string) => fieldA11y('qw-l', key, errors, help);
  // Pausing or resuming replaces any earlier "Saved" line, which would no longer be true.
  const status = trpc.quickwork.setListingStatus.useMutation({ onSuccess: () => { save.reset(); onSaved(); } });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const found = checkListing({ offer, category, categoryDetail, skills, rate, minHours, maxHours, availableFrom, availableUntil, onSite, remote, province, windows });
    const first = firstError(found, LISTING_ORDER);
    if (first) {
      document.getElementById(first === 'where' ? 'qw-l-where' : first.startsWith('window') ? `qw-l-${first}-from` : `qw-l-${first}`)?.focus();
      return;
    }
    save.mutate({
      offer,
      category: category as never,
      categoryDetail: category === 'other' ? categoryDetail : null,
      skills: skills.split(',').map((skill) => skill.trim()).filter(Boolean),
      windows,
      availableFrom: availableFrom || null,
      availableUntil: availableUntil || null,
      rate: Number(rate),
      rateUnit,
      minHours: minHours ? Number(minHours) : null,
      maxHours: maxHours ? Number(maxHours) : null,
      province: (province || null) as never,
      town: town || null,
      onSite,
      remote,
    });
  }

  const updateWindow = (index: number, patch: Partial<Window>) => setWindows(windows.map((window, at) => (at === index ? { ...window, ...patch } : window)));

  return (
    <section aria-labelledby="qw-mine" className="max-w-2xl">
      <h2 id="qw-mine" className="font-display text-2xl text-ink">{t('quickwork.listing.heading')}</h2>
      <p className="mt-2 text-ink/65">{t('quickwork.listing.body')}</p>
      {listing && (
        <div className="mt-6 flex flex-wrap items-center gap-3 rounded-xl border border-rule px-4 py-3">
          <p role="status" className="text-sm text-ink">{listing.status === 'active' ? t('quickwork.listing.active') : t('quickwork.listing.paused')}</p>
          <button type="button" className={secondaryButton} aria-disabled={status.isPending} onClick={() => !status.isPending && status.mutate({ status: listing.status === 'active' ? 'paused' : 'active' })}>
            {listing.status === 'active' ? t('quickwork.listing.pause') : t('quickwork.listing.resume')}
          </button>
        </div>
      )}
      {isAgeRequired(status.error) ? <AgeConfirmation onConfirmed={() => status.reset()} /> : <ErrorText error={status.error} />}
      <form onSubmit={submit} noValidate className="mt-6 space-y-5">
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.offer')}</span>
          <span id="qw-offer-help" className="block text-ink/65">{t('quickwork.listing.offer.help')}</span>
          <input required maxLength={160} {...a11y('offer', 'qw-offer-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={offer} onChange={(event) => setOffer(event.target.value)} />
          <FieldError id="qw-l-offer-error" error={errors.offer} />
        </label>
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.category')}</span>
          <select className={`${fieldClass} mt-1`} value={category} onChange={(event) => setCategory(event.target.value)}>
            {JOB_CATEGORIES.map((value) => <option key={value} value={value}>{label('jobs.category', value)}</option>)}
          </select>
        </label>
        {category === 'other' && (
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.categoryDetail')}</span>
            <span id="qw-l-kind-help" className="block text-ink/65">{t('quickwork.listing.categoryDetail.help')}</span>
            <input required maxLength={60} {...a11y('categoryDetail', 'qw-l-kind-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={categoryDetail} onChange={(event) => setCategoryDetail(event.target.value)} />
            <FieldError id="qw-l-categoryDetail-error" error={errors.categoryDetail} />
          </label>
        )}
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.skills')}</span>
          <span id="qw-skills-help" className="block text-ink/65">{t('quickwork.listing.skills.help')}</span>
          <input {...a11y('skills', 'qw-skills-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={skills} onChange={(event) => setSkills(event.target.value)} />
          <FieldError id="qw-l-skills-error" error={errors.skills} />
        </label>
        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('quickwork.listing.windows')}</legend>
          <p className="text-sm text-ink/65">{t('quickwork.listing.windows.help')}</p>
          <ul className="mt-2 space-y-2">
            {windows.map((window, index) => (
              <li key={index} className="relative grid grid-cols-2 items-end gap-2 rounded-xl border border-rule p-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:border-0 sm:p-0">
                <label className={`col-span-2 text-xs text-ink/80 sm:col-span-1 sm:pr-0 ${windows.length > 1 ? 'pr-16' : ''}`}>{t('quickwork.listing.day')}
                  <select className={`${fieldClass} mt-1`} value={window.day} onChange={(event) => updateWindow(index, { day: event.target.value as Window['day'] })}>
                    {DAYS.map((day) => <option key={day} value={day}>{t(`quickwork.day.${day}` as CopyKey)}</option>)}
                  </select>
                </label>
                <label className="text-xs text-ink/80">{t('quickwork.listing.from')}
                  <input type="time" required id={`qw-l-window${index}-from`} aria-invalid={errors[`window${index}`] ? true : undefined} aria-describedby={errors[`window${index}`] ? `qw-l-window${index}-error` : undefined} className={`${fieldClass} ${invalidClass} mt-1`} value={window.from} onChange={(event) => updateWindow(index, { from: event.target.value })} />
                </label>
                <label className="text-xs text-ink/80">{t('quickwork.listing.to')}
                  <input type="time" required aria-invalid={errors[`window${index}`] ? true : undefined} aria-describedby={errors[`window${index}`] ? `qw-l-window${index}-error` : undefined} className={`${fieldClass} ${invalidClass} mt-1`} value={window.to} onChange={(event) => updateWindow(index, { to: event.target.value })} />
                </label>
                {windows.length > 1 && (
                  <button type="button" className={`${secondaryButton} absolute right-3 top-[35px] sm:static`} aria-label={t('quickwork.listing.removeWindowN', { n: index + 1, time: windowLabel(window) })} onClick={() => setWindows(windows.filter((_, at) => at !== index))}>
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                )}
                <span className="col-span-2 sm:col-span-4"><FieldError id={`qw-l-window${index}-error`} error={errors[`window${index}`]} /></span>
              </li>
            ))}
          </ul>
          {windows.length < 14 && (
            <button type="button" className={`${secondaryButton} mt-2`} onClick={() => setWindows([...windows, { day: 'sat', from: '09:00', to: '13:00' }])}>
              <Plus size={16} aria-hidden="true" />{t('quickwork.listing.addWindow')}
            </button>
          )}
        </fieldset>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.availableFrom')}</span>
            <input type="date" min="2000-01-01" max="2100-12-31" {...a11y('availableFrom')} className={`${fieldClass} ${invalidClass} mt-1`} value={availableFrom} onChange={(event) => setAvailableFrom(event.target.value)} />
            <FieldError id="qw-l-availableFrom-error" error={errors.availableFrom} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.availableUntil')}</span>
            <input type="date" {...a11y('availableUntil')} className={`${fieldClass} ${invalidClass} mt-1`} value={availableUntil} onChange={(event) => setAvailableUntil(event.target.value)} />
            <FieldError id="qw-l-availableUntil-error" error={errors.availableUntil} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.rate')}</span>
            <input type="number" inputMode="decimal" min="1" step="0.01" required {...a11y('rate')} className={`${fieldClass} ${invalidClass} mt-1`} value={rate} onChange={(event) => setRate(event.target.value)} />
            <FieldError id="qw-l-rate-error" error={errors.rate} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.rateUnit')}</span>
            <select className={`${fieldClass} mt-1`} value={rateUnit} onChange={(event) => setRateUnit(event.target.value as (typeof UNITS)[number])}>
              {UNITS.map((unit) => <option key={unit} value={unit}>{t(`quickwork.unit.${unit}` as CopyKey)}</option>)}
            </select>
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.minHours')}</span>
            <input type="number" inputMode="numeric" min="1" max="744" {...a11y('minHours')} className={`${fieldClass} ${invalidClass} mt-1`} value={minHours} onChange={(event) => setMinHours(event.target.value)} />
            <FieldError id="qw-l-minHours-error" error={errors.minHours} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.maxHours')}</span>
            <input type="number" inputMode="numeric" min="1" max="744" {...a11y('maxHours')} className={`${fieldClass} ${invalidClass} mt-1`} value={maxHours} onChange={(event) => setMaxHours(event.target.value)} />
            <FieldError id="qw-l-maxHours-error" error={errors.maxHours} />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('quickwork.listing.where')}</legend>
          <div className="mt-2 flex flex-wrap gap-6">
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" id="qw-l-where" aria-invalid={errors.where ? true : undefined} aria-describedby={errors.where ? 'qw-l-where-error' : undefined} className="h-5 w-5 accent-[#A8541F]" checked={onSite} onChange={(event) => setOnSite(event.target.checked)} />{t('quickwork.listing.onSite')}</label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" aria-invalid={errors.where ? true : undefined} aria-describedby={errors.where ? 'qw-l-where-error' : undefined} className="h-5 w-5 accent-[#A8541F]" checked={remote} onChange={(event) => setRemote(event.target.checked)} />{t('quickwork.listing.remote')}</label>
          </div>
          <FieldError id="qw-l-where-error" error={errors.where} />
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.province')}</span>
              <select {...a11y('province')} className={`${fieldClass} ${invalidClass} mt-1`} value={province} onChange={(event) => setProvince(event.target.value)}>
                <option value="">{t('quickwork.task.provinceChoose')}</option>
                {ZAMBIA_PROVINCES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
              <FieldError id="qw-l-province-error" error={errors.province} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.town')}</span>
              <input maxLength={120} className={`${fieldClass} mt-1`} value={town} onChange={(event) => setTown(event.target.value)} />
            </label>
          </div>
        </fieldset>
        <FormSummary show={hasErrors} />
        {isAgeRequired(save.error) ? <AgeConfirmation onConfirmed={() => save.reset()} /> : <ErrorText error={save.error} />}
        {save.isSuccess && (
          <p role="status" className="text-sm text-[#0E5A47]">
            {save.data.status === 'active' && (!save.data.availableUntil || save.data.availableUntil >= lusakaToday())
              ? t('quickwork.listing.saved')
              : t('quickwork.listing.savedHidden')}
          </p>
        )}
        <button type="submit" className={primaryButton} aria-disabled={save.isPending}>
          {save.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {save.isPending ? t('quickwork.listing.saving') : t('quickwork.listing.save')}
        </button>
      </form>
    </section>
  );
}

function TaskSummary({ task, action }: { task: Task; action?: React.ReactNode }) {
  const place = task.remote ? t('quickwork.card.remote') : [task.town, task.province].filter(Boolean).join(', ');
  return (
    <article aria-label={task.title} className="rounded-2xl border border-rule bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="font-display text-lg text-ink">{task.title}</h3>
        <span className="rounded-full border border-rule px-3 py-1 text-xs text-ink/80">{t(`quickwork.task.status.${task.status}` as CopyKey)}</span>
      </div>
      <p className="mt-1 text-sm text-ink/65">{kindOf(task)} · {place}</p>
      <p className="mt-3 whitespace-pre-line text-base text-ink">{task.details}</p>
      <p className="mt-3 text-sm text-ink/80">{t('quickwork.task.done', { text: task.doneMeans })}</p>
      <p className="mt-2 text-sm text-ink/80">{t('quickwork.task.when', { date: formatDate(task.startsOn), hours: task.hours })}</p>
      <p className="mt-1 text-sm font-semibold text-ink">{t('quickwork.task.budgetLine', { amount: rateLabel(task.budgetNgwee, task.budgetUnit) })}</p>
      {action && <div className="mt-4">{action}</div>}
    </article>
  );
}

function PostTask() {
  const utils = trpc.useUtils();
  const mine = trpc.quickwork.myTasks.useQuery();
  const close = trpc.quickwork.closeTask.useMutation({ onSuccess: () => void utils.quickwork.myTasks.invalidate() });
  const reopen = trpc.quickwork.reopenTask.useMutation({ onSuccess: () => { void utils.quickwork.myTasks.invalidate(); void utils.offers.onMyTasks.invalidate(); } });
  const create = trpc.quickwork.createTask.useMutation({
    onSuccess: () => {
      void utils.quickwork.myTasks.invalidate();
      setForm(blank);
      setAttempted(false);
    },
  });
  const blank = { title: '', details: '', doneMeans: '', category: 'administration', categoryDetail: '', province: '', town: '', remote: false, startsOn: '', hours: '', budget: '', budgetUnit: 'job' as (typeof UNITS)[number] };
  const [form, setForm] = useState(blank);
  const set = (patch: Partial<typeof blank>) => setForm({ ...form, ...patch });
  const [attempted, setAttempted] = useState(false);
  const errors = attempted ? checkTask(form) : {};
  const a11y = (key: TaskField, help?: string) => fieldA11y('qw-t', key, errors, help);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setAttempted(true);
    const first = firstError(checkTask(form), TASK_ORDER);
    if (first) {
      document.getElementById(`qw-t-${first}`)?.focus();
      return;
    }
    create.mutate({
      title: form.title,
      details: form.details,
      doneMeans: form.doneMeans,
      category: form.category as never,
      categoryDetail: form.category === 'other' ? form.categoryDetail : null,
      province: (form.province || null) as never,
      town: form.town || null,
      remote: form.remote,
      startsOn: form.startsOn,
      hours: Number(form.hours),
      budget: Number(form.budget),
      budgetUnit: form.budgetUnit,
    });
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section aria-labelledby="qw-post">
        <h2 id="qw-post" className="font-display text-2xl text-ink">{t('quickwork.task.heading')}</h2>
        <p className="mt-2 text-ink/65">{t('quickwork.task.body')}</p>
        <form onSubmit={submit} noValidate className="mt-6 space-y-5">
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.title')}</span>
            <span id="qw-title-help" className="block text-ink/65">{t('quickwork.task.title.help')}</span>
            <input required maxLength={160} {...a11y('title', 'qw-title-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.title} onChange={(event) => set({ title: event.target.value })} />
            <FieldError id="qw-t-title-error" error={errors.title} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.details')}</span>
            <textarea required minLength={20} maxLength={4000} rows={4} {...a11y('details')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.details} onChange={(event) => set({ details: event.target.value })} />
            <FieldError id="qw-t-details-error" error={errors.details} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.doneMeans')}</span>
            <span id="qw-done-help" className="block text-ink/65">{t('quickwork.task.doneMeans.help')}</span>
            <input required minLength={10} maxLength={600} {...a11y('doneMeans', 'qw-done-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.doneMeans} onChange={(event) => set({ doneMeans: event.target.value })} />
            <FieldError id="qw-t-doneMeans-error" error={errors.doneMeans} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.category')}</span>
            <select className={`${fieldClass} mt-1`} value={form.category} onChange={(event) => set({ category: event.target.value })}>
              {JOB_CATEGORIES.map((value) => <option key={value} value={value}>{label('jobs.category', value)}</option>)}
            </select>
          </label>
          {form.category === 'other' && (
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.categoryDetail')}</span>
              <span id="qw-t-kind-help" className="block text-ink/65">{t('quickwork.listing.categoryDetail.help')}</span>
              <input required maxLength={60} {...a11y('categoryDetail', 'qw-t-kind-help')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.categoryDetail} onChange={(event) => set({ categoryDetail: event.target.value })} />
              <FieldError id="qw-t-categoryDetail-error" error={errors.categoryDetail} />
            </label>
          )}
          <fieldset>
            <legend className="text-sm font-medium text-ink">{t('quickwork.task.where')}</legend>
            <label className="mt-2 flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={form.remote} onChange={(event) => set({ remote: event.target.checked })} />{t('quickwork.task.remote')}</label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.province')}</span>
                <select {...a11y('province')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.province} onChange={(event) => set({ province: event.target.value })}>
                  <option value="">{t('quickwork.task.provinceChoose')}</option>
                  {ZAMBIA_PROVINCES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
                <FieldError id="qw-t-province-error" error={errors.province} />
              </label>
              <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.town')}</span>
                <input maxLength={120} className={`${fieldClass} mt-1`} value={form.town} onChange={(event) => set({ town: event.target.value })} />
              </label>
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.startsOn')}</span>
              <input type="date" required {...a11y('startsOn')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.startsOn} onChange={(event) => set({ startsOn: event.target.value })} />
              <FieldError id="qw-t-startsOn-error" error={errors.startsOn} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.hours')}</span>
              <input type="number" inputMode="numeric" min="1" max="744" required {...a11y('hours')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.hours} onChange={(event) => set({ hours: event.target.value })} />
              <FieldError id="qw-t-hours-error" error={errors.hours} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.budget')}</span>
              <input type="number" inputMode="decimal" min="1" step="0.01" required {...a11y('budget')} className={`${fieldClass} ${invalidClass} mt-1`} value={form.budget} onChange={(event) => set({ budget: event.target.value })} />
              <FieldError id="qw-t-budget-error" error={errors.budget} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.budgetUnit')}</span>
              <select className={`${fieldClass} mt-1`} value={form.budgetUnit} onChange={(event) => set({ budgetUnit: event.target.value as (typeof UNITS)[number] })}>
                {UNITS.map((unit) => <option key={unit} value={unit}>{t(`quickwork.unit.${unit}` as CopyKey)}</option>)}
              </select>
            </label>
          </div>
          <FormSummary show={Object.keys(errors).length > 0} />
          {isAgeRequired(create.error) ? <AgeConfirmation onConfirmed={() => create.reset()} /> : <ErrorText error={create.error} />}
          {create.isSuccess && <p role="status" className="text-sm text-[#0E5A47]">{t('quickwork.task.posted')}</p>}
          <button type="submit" className={primaryButton} aria-disabled={create.isPending}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {create.isPending ? t('quickwork.task.posting') : t('quickwork.task.submit')}
          </button>
        </form>
      </section>
      <section aria-labelledby="qw-my-tasks">
        <h2 id="qw-my-tasks" className="font-display text-2xl text-ink">{t('quickwork.task.mine')}</h2>
        <ErrorText error={close.error ?? reopen.error ?? mine.error} />
        {mine.isPending && <p role="status" className="mt-4 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>}
        {mine.data && mine.data.length === 0 && <p className="mt-4 text-sm text-ink/65">{t('quickwork.task.none')}</p>}
        <ul className="mt-4 space-y-4">
          {mine.data?.map((task) => (
            <li key={task.id}>
              <TaskSummary
                task={task}
                action={task.canReopen ? (
                  <button type="button" className={secondaryButton} aria-disabled={reopen.isPending} onClick={() => !reopen.isPending && reopen.mutate({ id: task.id })}>{t('offer.task.reopen')}</button>
                ) : task.status === 'open' && (
                  <div className="space-y-4 border-t border-rule pt-4">
                    <OffersOnTask task={task} />
                    <button type="button" className={secondaryButton} aria-disabled={close.isPending} onClick={() => !close.isPending && close.mutate({ id: task.id })}>
                      {t('quickwork.task.close')}
                    </button>
                  </div>
                )}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function OpenTasks() {
  const standing = trpc.quickwork.myListing.useQuery();
  const [filters, setFilters] = useState<Inputs['browseTasks']>({ page: 1 });
  const tasks = trpc.quickwork.browseTasks.useQuery(filters, { enabled: standing.data?.eligible === true, placeholderData: (previous) => previous });
  if (standing.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (standing.isError) return <ErrorText error={standing.error} />;
  if (standing.data && !standing.data.eligible) return <Standing reason={standing.data.reason!} />;
  const data = tasks.data;
  return (
    <section aria-labelledby="qw-tasks">
      <MyOffers />
      <h2 id="qw-tasks" className="sr-only">{t('quickwork.tasks.heading')}</h2>
      <Filters value={filters} onChange={setFilters} />
      <ErrorText error={tasks.error} />
      {tasks.isPending && <p role="status" className="mt-6 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>}
      {data && data.total === 0 && <div className="mt-8"><StateMessage title={t('quickwork.tasks.empty')} /></div>}
      {data && data.total > 0 && (
        <>
          <p role="status" className="mt-6 text-sm text-ink/65">{data.total === 1 ? t('quickwork.tasks.count.one') : t('quickwork.tasks.count', { count: data.total })}</p>
          <ul className="flow-list mt-4 space-y-4">{data.items.map((task) => <li key={task.id}><TaskSummary task={task} action={<OfferOnTask task={task} />} /></li>)}</ul>
          {data.page * data.pageSize < data.total && (
            <button type="button" className={`${secondaryButton} mt-6`} onClick={() => setFilters({ ...filters, page: (filters.page ?? 1) + 1 })}>{t('quickwork.more')}</button>
          )}
        </>
      )}
    </section>
  );
}

/** A face at the door. The panel holds its shape and its words if the picture never loads. */
function Hero() {
  return (
    <header className="grid min-h-60 grid-cols-[1.05fr_1fr] overflow-hidden rounded-[1.75rem] bg-malachite text-paper sm:min-h-80 md:grid-cols-2">
      <div className="flex min-w-0 flex-col justify-end p-4 min-[375px]:p-5 sm:p-10">
        <h1 className="font-display text-[clamp(1.375rem,7vw,1.875rem)] font-semibold tracking-[-0.03em] sm:text-6xl">{t('quickwork.title')}</h1>
        <p className="mt-2 text-base leading-snug text-paper/90 sm:mt-4 sm:text-xl">{t('quickwork.tagline')}</p>
      </div>
      <div className="relative overflow-hidden rounded-tl-[4rem] sm:rounded-tl-[7rem]">
        <div className="absolute inset-0"><Photo picture={PICTURES.goodNews} eager sizes="(min-width: 768px) 480px, 48vw" /></div>
      </div>
    </header>
  );
}

/** The first screen: what someone came to do, before any list or form. */
function ChooseSide() {
  const sides = [
    { side: 'client', to: '/quickwork?tab=talent', Icon: BriefcaseBusiness },
    { side: 'talent', to: '/quickwork?tab=tasks', Icon: Wallet },
  ] as const;
  return (
    <section aria-labelledby="qw-choose">
      <h2 id="qw-choose" className="font-display text-2xl text-ink">{t('quickwork.choose.title')}</h2>
      <ul className="mt-4 grid max-w-2xl gap-3 sm:grid-cols-2">
        {sides.map(({ side, to, Icon }) => (
          <li key={side}>
            <Link to={to} className="flex h-full items-start gap-4 rounded-2xl bg-white p-5 transition-colors [@media(hover:hover)]:hover:bg-ink/[0.04] active:bg-ink/[0.04] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-copper">
              <Icon className="mt-0.5 h-6 w-6 shrink-0 text-copper-deep" aria-hidden="true" />
              <span>
                <span className="block text-lg font-semibold text-ink">{t(`quickwork.choose.${side}` as CopyKey)}</span>
                <span className="mt-1 block leading-relaxed text-ink/80">{t(`quickwork.choose.${side}.body` as CopyKey)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function PilotNote() {
  return (
    <section aria-labelledby="qw-pilot" className="mt-6 max-w-2xl border-l-2 border-[#A8541F] pl-4">
      <h2 id="qw-pilot" className="font-medium text-ink">{t('quickwork.pilot.title')}</h2>
      <p className="mt-1 text-sm leading-relaxed text-ink/80">{t('quickwork.pilot.body')}</p>
    </section>
  );
}

const TABS: Tab[] = ['talent', 'post', 'bookings', 'mine', 'tasks'];

export default function QuickWork() {
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((value) => value === params.get('tab')) ?? null;
  const waiting = useBookingsWaiting();
  const withOffers = useTasksWithOffers();
  return (
    <PageShell>
      {tab === null ? <Hero /> : (
        <>
          <p className="label-mono text-copper-deep">{t('quickwork.tagline')}</p>
          <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{t('quickwork.title')}</h1>
        </>
      )}
      {/* The first screen is one question. Members with work in hand go straight to it. */}
      {tab === null && <div className="mt-8"><ChooseSide /></div>}
      {(tab === 'talent' || tab === 'post') && (
        <>
          <p className="mt-3 max-w-2xl text-lg text-ink/80">{t('quickwork.intro')}</p>
          <PilotNote />
        </>
      )}
      <nav aria-label={t('quickwork.title')} className="mt-8 flex flex-wrap gap-2">
        {TABS.map((value) => (
          <Chip key={value} active={tab === value} onClick={() => setParams({ tab: value }, { replace: tab !== null })}>{value === 'bookings' && waiting > 0 ? t('quickwork.tab.bookingsWaiting', { count: waiting }) : value === 'post' && withOffers > 0 ? `${t('quickwork.tab.post')} (${withOffers})` : t(`quickwork.tab.${value}` as CopyKey)}</Chip>
        ))}
      </nav>
      <div className="mt-8">
        {tab === null && <PilotNote />}
        {tab === 'talent' && <FindTalent />}
        {tab === 'post' && <PostTask />}
        {tab === 'mine' && <MyAvailability />}
        {tab === 'tasks' && <OpenTasks />}
        {tab === 'bookings' && <Bookings />}
      </div>
    </PageShell>
  );
}
