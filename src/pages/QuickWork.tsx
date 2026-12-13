// PDR-0033 step 1: QuickWork. Talent cards, availability and tasks.
// "Capable and available. Not idle." Booking and payment arrive in later steps,
// so nothing here offers them yet (the page only shows what the server does).
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { BadgeCheck, Clock, Loader2, MapPin, Plus, Trash2 } from 'lucide-react';
import type { inferRouterInputs, inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { JOB_CATEGORIES, ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { Chip, PageShell, StateMessage, fieldClass, formatDate, label, primaryButton, secondaryButton } from '@/components/jobs/jobUi';

type Outputs = inferRouterOutputs<AppRouter>['quickwork'];
type Inputs = inferRouterInputs<AppRouter>['quickwork'];
type Card = Outputs['browseTalent']['items'][number];
type Task = Outputs['myTasks'][number];
type Window = { day: (typeof DAYS)[number]; from: string; to: string };
type Tab = 'talent' | 'post' | 'mine' | 'tasks';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const UNITS = ['hour', 'day', 'job'] as const;
const kwacha = new Intl.NumberFormat('en-ZM', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const money = (ngwee: number) => kwacha.format(ngwee / 100);
const rateLabel = (ngwee: number, unit: (typeof UNITS)[number]) => t(`quickwork.rate.${unit}` as CopyKey, { amount: money(ngwee) });
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]!.toUpperCase()).join('');
const windowLabel = (window: { day: string; from: string; to: string }) => `${t(`quickwork.day.${window.day}` as CopyKey)} ${window.from}–${window.to}`;

/** Only approved copy reaches the member. */
function quickworkError(error: { message?: string; data?: { code?: string } | null } | null | undefined): string | null {
  if (!error) return null;
  const message = error.message ?? '';
  if (message === 'QW_TOO_MANY_TASKS') return t('quickwork.error.QW_TOO_MANY_TASKS');
  if (['QW_NEEDS_PROFILE', 'QW_NEEDS_VETTING', 'PLEDGE_REQUIRED'].includes(message)) return t(`quickwork.standing.${message}` as CopyKey);
  if (error.data?.code === 'BAD_REQUEST') return t('quickwork.error.invalid');
  return t('global.error.generic.title');
}

function ErrorText({ error }: { error: Parameters<typeof quickworkError>[0] }) {
  const text = quickworkError(error);
  return text ? <p role="alert" className="mt-3 text-sm text-red-800">{text}</p> : null;
}

function Filters({ value, onChange }: { value: Inputs['browseTalent']; onChange: (next: Inputs['browseTalent']) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <label className="block text-sm text-ink">
        <span className="font-medium">{t('quickwork.filter.category')}</span>
        <select className={`${fieldClass} mt-1`} value={value.category ?? ''} onChange={(event) => onChange({ ...value, page: 1, category: (event.target.value || undefined) as never })}>
          <option value="">{t('quickwork.filter.any')}</option>
          {JOB_CATEGORIES.map((category) => <option key={category} value={category}>{label('jobs.category', category)}</option>)}
        </select>
      </label>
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
          <span aria-hidden="true" className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[#A8541F] font-display text-lg text-white">
            {initials(card.name)}
          </span>
          <div className="min-w-0">
            <h3 className="font-display text-lg leading-tight text-ink">{card.name}</h3>
            <p className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-[#0E5A47]">
              <BadgeCheck size={16} aria-hidden="true" />
              {t('quickwork.card.verified')}
            </p>
            {card.roleName && <p className="text-sm text-ink/65">{card.roleName}</p>}
          </div>
        </div>
        <p className="mt-4 text-base text-ink">{card.offer}</p>
        {card.skills.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-2" aria-label={t('quickwork.listing.skills')}>
            {card.skills.map((skill) => <li key={skill} className="rounded-full border border-rule px-3 py-1 text-xs text-ink/80">{skill}</li>)}
          </ul>
        )}
        <dl className="mt-4 grid grid-cols-3 divide-x divide-rule rounded-xl bg-ink/[0.03] py-3 text-center">
          <div className="px-2">
            <dt className="sr-only">{t('quickwork.listing.rate')}</dt>
            <dd className="text-sm font-semibold text-ink">{rateLabel(card.rateNgwee, card.rateUnit)}</dd>
          </div>
          <div className="px-2">
            <dt className="sr-only">{t('quickwork.listing.where')}</dt>
            <dd className="text-sm text-ink">{[card.onSite && t('quickwork.card.onSite'), card.remote && t('quickwork.card.remote')].filter(Boolean).join(' · ')}</dd>
          </div>
          <div className="px-2">
            <dt className="sr-only">{t('quickwork.card.new')}</dt>
            <dd className="text-sm text-ink">{t('quickwork.card.new')}</dd>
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
          <ul className="mt-4 grid gap-5 sm:grid-cols-2">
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
  return <ListingForm listing={mine.data.listing} onSaved={() => void utils.quickwork.myListing.invalidate()} />;
}

function ListingForm({ listing, onSaved }: { listing: Outputs['myListing']['listing']; onSaved: () => void }) {
  const [offer, setOffer] = useState(listing?.offer ?? '');
  const [category, setCategory] = useState<string>(listing?.category ?? 'administration');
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
  const status = trpc.quickwork.setListingStatus.useMutation({ onSuccess: onSaved });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    save.mutate({
      offer,
      category: category as never,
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
      <ErrorText error={status.error} />
      <form onSubmit={submit} className="mt-6 space-y-5">
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.offer')}</span>
          <span id="qw-offer-help" className="block text-ink/65">{t('quickwork.listing.offer.help')}</span>
          <input required maxLength={160} aria-describedby="qw-offer-help" className={`${fieldClass} mt-1`} value={offer} onChange={(event) => setOffer(event.target.value)} />
        </label>
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.category')}</span>
          <select className={`${fieldClass} mt-1`} value={category} onChange={(event) => setCategory(event.target.value)}>
            {JOB_CATEGORIES.map((value) => <option key={value} value={value}>{label('jobs.category', value)}</option>)}
          </select>
        </label>
        <label className="block text-sm text-ink">
          <span className="font-medium">{t('quickwork.listing.skills')}</span>
          <span id="qw-skills-help" className="block text-ink/65">{t('quickwork.listing.skills.help')}</span>
          <input aria-describedby="qw-skills-help" className={`${fieldClass} mt-1`} value={skills} onChange={(event) => setSkills(event.target.value)} />
        </label>
        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('quickwork.listing.windows')}</legend>
          <p className="text-sm text-ink/65">{t('quickwork.listing.windows.help')}</p>
          <ul className="mt-2 space-y-2">
            {windows.map((window, index) => (
              <li key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] items-end gap-2">
                <label className="text-xs text-ink/80">{t('quickwork.listing.day')}
                  <select className={`${fieldClass} mt-1`} value={window.day} onChange={(event) => updateWindow(index, { day: event.target.value as Window['day'] })}>
                    {DAYS.map((day) => <option key={day} value={day}>{t(`quickwork.day.${day}` as CopyKey)}</option>)}
                  </select>
                </label>
                <label className="text-xs text-ink/80">{t('quickwork.listing.from')}
                  <input type="time" required className={`${fieldClass} mt-1`} value={window.from} onChange={(event) => updateWindow(index, { from: event.target.value })} />
                </label>
                <label className="text-xs text-ink/80">{t('quickwork.listing.to')}
                  <input type="time" required className={`${fieldClass} mt-1`} value={window.to} onChange={(event) => updateWindow(index, { to: event.target.value })} />
                </label>
                <button type="button" className={secondaryButton} aria-label={`${t('quickwork.listing.removeWindow')} ${windowLabel(window)}`} disabled={windows.length === 1} onClick={() => setWindows(windows.filter((_, at) => at !== index))}>
                  <Trash2 size={16} aria-hidden="true" />
                </button>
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
            <input type="date" className={`${fieldClass} mt-1`} value={availableFrom} onChange={(event) => setAvailableFrom(event.target.value)} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.availableUntil')}</span>
            <input type="date" className={`${fieldClass} mt-1`} value={availableUntil} onChange={(event) => setAvailableUntil(event.target.value)} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.rate')}</span>
            <input type="number" inputMode="decimal" min="1" step="0.01" required className={`${fieldClass} mt-1`} value={rate} onChange={(event) => setRate(event.target.value)} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.rateUnit')}</span>
            <select className={`${fieldClass} mt-1`} value={rateUnit} onChange={(event) => setRateUnit(event.target.value as (typeof UNITS)[number])}>
              {UNITS.map((unit) => <option key={unit} value={unit}>{t(`quickwork.unit.${unit}` as CopyKey)}</option>)}
            </select>
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.minHours')}</span>
            <input type="number" inputMode="numeric" min="1" max="744" className={`${fieldClass} mt-1`} value={minHours} onChange={(event) => setMinHours(event.target.value)} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.maxHours')}</span>
            <input type="number" inputMode="numeric" min="1" max="744" className={`${fieldClass} mt-1`} value={maxHours} onChange={(event) => setMaxHours(event.target.value)} />
          </label>
        </div>
        <fieldset>
          <legend className="text-sm font-medium text-ink">{t('quickwork.listing.where')}</legend>
          <div className="mt-2 flex flex-wrap gap-6">
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={onSite} onChange={(event) => setOnSite(event.target.checked)} />{t('quickwork.listing.onSite')}</label>
            <label className="flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={remote} onChange={(event) => setRemote(event.target.checked)} />{t('quickwork.listing.remote')}</label>
          </div>
          <div className="mt-2 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.province')}</span>
              <select className={`${fieldClass} mt-1`} value={province} onChange={(event) => setProvince(event.target.value)}>
                <option value="">{t('quickwork.filter.any')}</option>
                {ZAMBIA_PROVINCES.map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.listing.town')}</span>
              <input maxLength={120} className={`${fieldClass} mt-1`} value={town} onChange={(event) => setTown(event.target.value)} />
            </label>
          </div>
        </fieldset>
        <ErrorText error={save.error} />
        {save.isSuccess && <p role="status" className="text-sm text-[#0E5A47]">{t('quickwork.listing.saved')}</p>}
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
      <p className="mt-1 text-sm text-ink/65">{label('jobs.category', task.category)} · {place}</p>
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
  const create = trpc.quickwork.createTask.useMutation({
    onSuccess: () => {
      void utils.quickwork.myTasks.invalidate();
      setForm(blank);
    },
  });
  const blank = { title: '', details: '', doneMeans: '', category: 'administration', province: '', town: '', remote: false, startsOn: '', hours: '', budget: '', budgetUnit: 'job' as (typeof UNITS)[number] };
  const [form, setForm] = useState(blank);
  const set = (patch: Partial<typeof blank>) => setForm({ ...form, ...patch });

  function submit(event: React.FormEvent) {
    event.preventDefault();
    create.mutate({
      title: form.title,
      details: form.details,
      doneMeans: form.doneMeans,
      category: form.category as never,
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
        <form onSubmit={submit} className="mt-6 space-y-5">
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.title')}</span>
            <span id="qw-title-help" className="block text-ink/65">{t('quickwork.task.title.help')}</span>
            <input required maxLength={160} aria-describedby="qw-title-help" className={`${fieldClass} mt-1`} value={form.title} onChange={(event) => set({ title: event.target.value })} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.details')}</span>
            <textarea required minLength={20} maxLength={4000} rows={4} className={`${fieldClass} mt-1`} value={form.details} onChange={(event) => set({ details: event.target.value })} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.doneMeans')}</span>
            <span id="qw-done-help" className="block text-ink/65">{t('quickwork.task.doneMeans.help')}</span>
            <input required minLength={10} maxLength={600} aria-describedby="qw-done-help" className={`${fieldClass} mt-1`} value={form.doneMeans} onChange={(event) => set({ doneMeans: event.target.value })} />
          </label>
          <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.category')}</span>
            <select className={`${fieldClass} mt-1`} value={form.category} onChange={(event) => set({ category: event.target.value })}>
              {JOB_CATEGORIES.map((value) => <option key={value} value={value}>{label('jobs.category', value)}</option>)}
            </select>
          </label>
          <fieldset>
            <legend className="text-sm font-medium text-ink">{t('quickwork.task.where')}</legend>
            <label className="mt-2 flex min-h-11 items-center gap-3 text-sm text-ink"><input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={form.remote} onChange={(event) => set({ remote: event.target.checked })} />{t('quickwork.task.remote')}</label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.province')}</span>
                <select className={`${fieldClass} mt-1`} value={form.province} onChange={(event) => set({ province: event.target.value })}>
                  <option value="">{t('quickwork.filter.any')}</option>
                  {ZAMBIA_PROVINCES.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.town')}</span>
                <input maxLength={120} className={`${fieldClass} mt-1`} value={form.town} onChange={(event) => set({ town: event.target.value })} />
              </label>
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.startsOn')}</span>
              <input type="date" required className={`${fieldClass} mt-1`} value={form.startsOn} onChange={(event) => set({ startsOn: event.target.value })} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.hours')}</span>
              <input type="number" inputMode="numeric" min="1" max="744" required className={`${fieldClass} mt-1`} value={form.hours} onChange={(event) => set({ hours: event.target.value })} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.budget')}</span>
              <input type="number" inputMode="decimal" min="1" step="0.01" required className={`${fieldClass} mt-1`} value={form.budget} onChange={(event) => set({ budget: event.target.value })} />
            </label>
            <label className="block text-sm text-ink"><span className="font-medium">{t('quickwork.task.budgetUnit')}</span>
              <select className={`${fieldClass} mt-1`} value={form.budgetUnit} onChange={(event) => set({ budgetUnit: event.target.value as (typeof UNITS)[number] })}>
                {UNITS.map((unit) => <option key={unit} value={unit}>{t(`quickwork.unit.${unit}` as CopyKey)}</option>)}
              </select>
            </label>
          </div>
          <ErrorText error={create.error} />
          {create.isSuccess && <p role="status" className="text-sm text-[#0E5A47]">{t('quickwork.task.posted')}</p>}
          <button type="submit" className={primaryButton} aria-disabled={create.isPending}>
            {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {create.isPending ? t('quickwork.task.posting') : t('quickwork.task.submit')}
          </button>
        </form>
      </section>
      <section aria-labelledby="qw-my-tasks">
        <h2 id="qw-my-tasks" className="font-display text-2xl text-ink">{t('quickwork.task.mine')}</h2>
        <ErrorText error={close.error ?? mine.error} />
        {mine.data && mine.data.length === 0 && <p className="mt-4 text-sm text-ink/65">{t('quickwork.task.none')}</p>}
        <ul className="mt-4 space-y-4">
          {mine.data?.map((task) => (
            <li key={task.id}>
              <TaskSummary
                task={task}
                action={task.status === 'open' && (
                  <button type="button" className={secondaryButton} aria-disabled={close.isPending} onClick={() => !close.isPending && close.mutate({ id: task.id })}>
                    {t('quickwork.task.close')}
                  </button>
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
  if (standing.data && !standing.data.eligible) return <Standing reason={standing.data.reason!} />;
  const data = tasks.data;
  return (
    <section aria-labelledby="qw-tasks">
      <h2 id="qw-tasks" className="sr-only">{t('quickwork.tasks.heading')}</h2>
      <Filters value={filters} onChange={setFilters} />
      <ErrorText error={tasks.error} />
      {data && data.total === 0 && <div className="mt-8"><StateMessage title={t('quickwork.tasks.empty')} /></div>}
      {data && data.total > 0 && (
        <>
          <p role="status" className="mt-6 text-sm text-ink/65">{data.total === 1 ? t('quickwork.tasks.count.one') : t('quickwork.tasks.count', { count: data.total })}</p>
          <ul className="mt-4 space-y-4">{data.items.map((task) => <li key={task.id}><TaskSummary task={task} /></li>)}</ul>
          {data.page * data.pageSize < data.total && (
            <button type="button" className={`${secondaryButton} mt-6`} onClick={() => setFilters({ ...filters, page: (filters.page ?? 1) + 1 })}>{t('quickwork.more')}</button>
          )}
        </>
      )}
    </section>
  );
}

const TABS: Tab[] = ['talent', 'post', 'mine', 'tasks'];

export default function QuickWork() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get('tab') as Tab) ? params.get('tab') : 'talent') as Tab;
  return (
    <PageShell>
      <p className="label-mono text-copper-deep">{t('quickwork.tagline')}</p>
      <h1 className="mt-2 font-display text-3xl text-ink sm:text-4xl">{t('quickwork.title')}</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink/80">{t('quickwork.intro')}</p>
      <nav aria-label={t('quickwork.title')} className="mt-8 flex gap-2 overflow-x-auto pb-1">
        {TABS.map((value) => (
          <Chip key={value} active={tab === value} onClick={() => setParams({ tab: value }, { replace: true })}>{t(`quickwork.tab.${value}` as CopyKey)}</Chip>
        ))}
      </nav>
      <div className="mt-8">
        {tab === 'talent' && <FindTalent />}
        {tab === 'post' && <PostTask />}
        {tab === 'mine' && <MyAvailability />}
        {tab === 'tasks' && <OpenTasks />}
      </div>
    </PageShell>
  );
}
