// PDR-0036: QuickWork booking. The phone check, the booking form (the agreement) and the
// Bookings tab. The server decides every step; buttons appear only when `can` says so, and the
// server checks each one again.
import { useEffect, useRef, useState } from 'react';
import { Loader2, Phone } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { Link } from 'react-router';
import { ZAMBIA_PROVINCES } from '@api/lib/jobsCatalog';
import { AGREEMENT_VERSION, DEPOSIT_PERCENT, MIN_PRICE_KWACHA, depositFor, isSignature } from '@api/lib/quickworkAgreement';
import { trpc } from '@/providers/trpc';
import { t, type CopyKey } from '@/copy';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { StateMessage, fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';

type Booking = inferRouterOutputs<AppRouter>['booking']['mine']['asClient'][number];
type Card = inferRouterOutputs<AppRouter>['quickwork']['browseTalent']['items'][number];
type Unit = 'hour' | 'day' | 'job';

const wholeKwacha = new Intl.NumberFormat('en-ZM', { maximumFractionDigits: 0 });
const kwachaNgwee = new Intl.NumberFormat('en-ZM', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = (ngwee: number) => (ngwee % 100 === 0 ? wholeKwacha : kwachaNgwee).format(ngwee / 100);
export const rateLabel = (ngwee: number, unit: Unit) => t(`quickwork.rate.${unit}` as CopyKey, { amount: money(ngwee) });
export const when = (at: Date | string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lusaka', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(at));

/** Approved copy for a server code; anything unexpected gets the generic line. */
export function codeText(prefix: 'phone' | 'booking', error: { message?: string; data?: { code?: string } | null } | null | undefined): string | null {
  if (!error) return null;
  if (prefix === 'booking' && error.data?.code === 'CONFLICT' && error.message?.startsWith('QW_BOOKING_')) return t('booking.error.conflict');
  const key = `${prefix}.error.${error.message}`;
  try {
    const text = t(key as CopyKey);
    if (text && text !== key) return text;
  } catch {
    // fall through to the generic line
  }
  return t(`${prefix}.error.generic` as CopyKey);
}

export function Alert({ text }: { text: string | null }) {
  return text ? <p role="alert" className="mt-3 text-sm font-medium text-[#8A4316]">{text}</p> : null;
}

// ── Phone check ───────────────────────────────────────────────────────────────

export function PhoneCheck({ onVerified }: { onVerified?: () => void }) {
  const utils = trpc.useUtils();
  const status = trpc.phone.status.useQuery();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [wrong, setWrong] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const start = trpc.phone.start.useMutation({ onSuccess: (data) => { setSentTo(data.sentTo); setCode(''); setWrong(null); requestAnimationFrame(() => codeRef.current?.focus()); } });
  const confirm = trpc.phone.confirm.useMutation({
    onSuccess: (data) => {
      if (data.ok) {
        void utils.phone.status.invalidate();
        onVerified?.();
      } else {
        setWrong(data.error);
        if (data.error === 'CODE_LOCKED') setSentTo(null);
      }
    },
  });

  if (status.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (status.isError) return <Alert text={t('phone.error.generic')} />;
  if (status.data.verified) return <p className="text-sm text-[#0E5A47]">{t('phone.verified', { phone: status.data.phone ?? '' })}</p>;
  if (!status.data.available) return <StateMessage title={t('phone.unavailable')} />;

  return (
    <section aria-labelledby="phone-heading" className="rounded-2xl border border-rule p-5">
      <h3 id="phone-heading" className="font-display text-lg text-ink">{t('phone.heading')}</h3>
      <p className="mt-1 text-sm text-ink/80">{t('phone.body')}</p>
      {!sentTo ? (
        <form noValidate className="mt-4" onSubmit={(event) => { event.preventDefault(); if (!start.isPending) { confirm.reset(); start.mutate({ phone }); } }}>
          <label htmlFor="phone-number" className="text-sm font-medium text-ink">{t('phone.label')}</label>
          <input id="phone-number" type="tel" inputMode="tel" autoComplete="tel-national" aria-describedby="phone-hint" className={`${fieldClass} mt-1`} value={phone} onChange={(event) => setPhone(event.target.value)} />
          <p id="phone-hint" className="mt-1 text-xs text-ink/65">{t('phone.hint')}</p>
          <button type="submit" className={`${primaryButton} mt-4`} aria-disabled={start.isPending}>
            {start.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}{t('phone.send')}
          </button>
          {/* A locked code sends the member back here, so its message shows here too. */}
          <Alert text={(wrong === 'CODE_LOCKED' || confirm.error?.message === 'CODE_LOCKED') && !start.error ? t('phone.error.CODE_LOCKED') : codeText('phone', start.error)} />
        </form>
      ) : (
        <form noValidate className="mt-4" onSubmit={(event) => { event.preventDefault(); if (!confirm.isPending && /^\d{6}$/.test(code)) confirm.mutate({ code }); }}>
          <p role="status" className="text-sm text-ink">{t('phone.sentTo', { phone: sentTo })}</p>
          <label htmlFor="phone-code" className="mt-3 block text-sm font-medium text-ink">{t('phone.code')}</label>
          <input ref={codeRef} id="phone-code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} className={`${fieldClass} mt-1 tracking-[0.3em]`} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} />
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} aria-disabled={confirm.isPending || code.length !== 6}>{t('phone.confirm')}</button>
            <button type="button" className={secondaryButton} onClick={() => { setSentTo(null); start.reset(); }}>{t('phone.resend')}</button>
          </div>
          <Alert text={wrong ? t(`phone.error.${wrong}` as CopyKey) : codeText('phone', confirm.error)} />
        </form>
      )}
    </section>
  );
}

// ── The agreement (PDR-0041) ─────────────────────────────────────────────────

/** Exactly what both people sign, with the amounts worked out. Used before signing and afterwards. */
export function AgreementTerms({ priceNgwee, signedDeposit }: { priceNgwee: number | null; signedDeposit?: number }) {
  const deposit = signedDeposit ?? (priceNgwee ? depositFor(priceNgwee) : null);
  const rows = priceNgwee && deposit ? ([['total', priceNgwee], ['deposit', deposit], ['balance', priceNgwee - deposit]] as const) : [];
  return (
    <>
      {rows.length > 0 && (
        <dl className="mb-4 border-b border-rule pb-4">
          {rows.map(([key, amount]) => (
            <div key={key} className={`flex justify-between gap-4 py-1 ${key === 'total' ? 'font-medium text-ink' : ''}`}>
              <dt>{t(`agreement.money.${key}` as CopyKey)}</dt>
              <dd className="tabular-nums text-ink">K{money(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="list-disc space-y-2 pl-4">
        <li>{t('agreement.term.money')}</li>
        <li>{t('agreement.term.deposit', { percent: DEPOSIT_PERCENT })}</li>
        <li>{t('agreement.term.balance')}</li>
        <li>{t('agreement.term.cancel')}</li>
        <li>{t('agreement.term.record')}</li>
      </ul>
    </>
  );
}

export function SignatureField({ id, value, onChange, missing }: { id: string; value: string; onChange: (value: string) => void; missing: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-ink">{t('agreement.sign.label')}</label>
      <input id={id} autoComplete="name" maxLength={120} aria-invalid={missing || undefined} aria-describedby={`${id}-help`} className={`${fieldClass} mt-1`} value={value} onChange={(event) => onChange(event.target.value)} />
      <p id={`${id}-help`} className={`mt-1 text-xs ${missing ? 'font-medium text-[#8A4316]' : 'text-ink/65'}`}>{t(missing ? 'agreement.sign.missing' : 'agreement.sign.help')}</p>
    </div>
  );
}

/** The whole price in kwacha, when the rate alone settles it. A day rate does not, so the client types it. */
export const wholePrice = (ngwee: number, unit: Unit, hours: number) => (unit === 'day' || !hours ? '' : String((unit === 'hour' ? ngwee * hours : ngwee) / 100));

// ── Booking form (the agreement) ─────────────────────────────────────────────

function lusakaDefault() {
  // Tomorrow at 09:00 in Lusaka.
  const tomorrow = new Date(Date.now() + 26 * 3_600_000);
  return tomorrow.toISOString().slice(0, 10);
}

export function BookButton({ card }: { card: Card }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  if (card.isMine) return <p className="mt-5 text-center text-sm text-ink/65">{t('booking.ownCard')}</p>;
  return (
    <>
      <button ref={trigger} type="button" className={`${primaryButton} mt-5 w-full`} onClick={() => setOpen(true)}>{t('booking.book', { name: card.name.split(' ')[0] ?? card.name })}</button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="max-h-[92vh] overflow-y-auto bg-paper px-4 pt-6 sm:mx-auto sm:max-w-2xl sm:rounded-t-2xl sm:px-8"
          // Opened from state, not a SheetTrigger, so return focus to the Book button ourselves.
          onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}
        >
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="font-display text-2xl text-ink">{t('booking.heading', { name: card.name })}</SheetTitle>
            <SheetDescription className="text-sm text-ink/80">{card.offer}</SheetDescription>
          </SheetHeader>
          <BookingForm card={card} onClose={() => setOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  );
}

function BookingForm({ card, onClose }: { card: Card; onClose: () => void }) {
  const utils = trpc.useUtils();
  const phone = trpc.phone.status.useQuery();
  const tasks = trpc.quickwork.myTasks.useQuery();
  const first = card.name.split(' ')[0] ?? card.name;
  const blank = {
    taskId: '',
    title: '',
    details: '',
    doneMeans: '',
    date: lusakaDefault(),
    time: '09:00',
    hours: String(card.minHours ?? 2),
    province: card.province ?? '',
    town: '',
    remote: card.remote && !card.onSite,
    price: wholePrice(card.rateNgwee, card.rateUnit as Unit, card.minHours ?? 2),
    phone: '',
    signedName: '',
  };
  // The price follows the hours until the client types their own.
  const [ownPrice, setOwnPrice] = useState(false);
  const [signMissing, setSignMissing] = useState(false);
  const [form, setForm] = useState(blank);
  const set = (patch: Partial<typeof blank>) => setForm((current) => ({ ...current, ...patch }));
  const create = trpc.booking.create.useMutation({ onSuccess: () => void utils.booking.mine.invalidate() });
  const statusRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (create.isSuccess) statusRef.current?.focus(); }, [create.isSuccess]);

  function useTask(taskId: string) {
    const task = tasks.data?.find((item) => item.id === taskId);
    if (!task) return set({ taskId: '' });
    set({
      taskId,
      title: task.title,
      details: task.details,
      doneMeans: task.doneMeans,
      date: task.startsOn,
      hours: String(task.hours),
      province: task.province ?? '',
      town: task.town ?? '',
      remote: task.remote,
      price: wholePrice(task.budgetNgwee, task.budgetUnit as Unit, task.hours),
    });
    setOwnPrice(true);
  }

  if (phone.isPending) return <p role="status" className="mt-6 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (!phone.data) return <div className="mt-6"><Alert text={t('phone.error.generic')} /></div>;
  // Until an SMS provider is connected the client gives a number here and it is labelled as unchecked.
  const needsPhone = !phone.data.verified && !phone.data.available;
  if (!phone.data.verified && !needsPhone) return <div className="mt-6"><PhoneCheck /></div>;
  if (create.isSuccess) {
    return (
      <div className="mt-6">
        <p ref={statusRef} tabIndex={-1} role="status" className="text-base text-ink focus:outline-none">{t('booking.sent', { name: first })}</p>
        <button type="button" className={`${secondaryButton} mt-4`} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
    );
  }

  const openTasks = (tasks.data ?? []).filter((task) => task.status === 'open');
  return (
    <form
      noValidate
      className="mt-6 space-y-4 pb-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (create.isPending) return;
        const signedName = form.signedName.trim();
        setSignMissing(!isSignature(signedName));
        if (!isSignature(signedName)) { document.getElementById('bk-sign')?.focus(); return; }
        create.mutate({
          talentId: card.talentId,
          taskId: form.taskId || undefined,
          title: form.title,
          details: form.details,
          doneMeans: form.doneMeans,
          date: form.date,
          time: form.time,
          hours: Number(form.hours),
          province: (form.province || null) as (typeof ZAMBIA_PROVINCES)[number] | null,
          town: form.town || null,
          remote: form.remote,
          price: Number(form.price),
          signedName,
          agreementVersion: AGREEMENT_VERSION,
          phone: needsPhone ? form.phone : undefined,
        });
      }}
    >
      {openTasks.length > 0 && (
        <label className="block text-sm font-medium text-ink">{t('booking.useTask')}
          <select className={`${fieldClass} mt-1`} value={form.taskId} onChange={(event) => useTask(event.target.value)}>
            <option value="">{t('booking.useTask.none')}</option>
            {openTasks.map((task) => <option key={task.id} value={task.id}>{task.title}</option>)}
          </select>
        </label>
      )}
      <label className="block text-sm font-medium text-ink">{t('booking.title')}
        <input required maxLength={160} className={`${fieldClass} mt-1`} value={form.title} onChange={(event) => set({ title: event.target.value })} />
      </label>
      <label className="block text-sm font-medium text-ink">{t('booking.details')}
        <textarea required rows={3} maxLength={4000} className={`${fieldClass} mt-1`} value={form.details} onChange={(event) => set({ details: event.target.value })} />
      </label>
      <label className="block text-sm font-medium text-ink">{t('booking.doneMeans')}
        <input required maxLength={600} aria-describedby="bk-done-help" className={`${fieldClass} mt-1`} value={form.doneMeans} onChange={(event) => set({ doneMeans: event.target.value })} />
        <span id="bk-done-help" className="mt-1 block text-xs font-normal text-ink/65">{t('booking.doneMeans.help')}</span>
      </label>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="block text-sm font-medium text-ink">{t('booking.date')}
          <input type="date" required className={`${fieldClass} mt-1`} value={form.date} onChange={(event) => set({ date: event.target.value })} />
        </label>
        <label className="block text-sm font-medium text-ink">{t('booking.time')}
          <input type="time" required className={`${fieldClass} mt-1`} value={form.time} onChange={(event) => set({ time: event.target.value })} />
        </label>
        <label className="block text-sm font-medium text-ink">{t('booking.hours')}
          <input type="number" inputMode="numeric" min={card.minHours ?? 1} max={card.maxHours ?? 744} required aria-describedby={card.minHours && card.maxHours ? 'bk-hours-help' : undefined} className={`${fieldClass} mt-1`} value={form.hours} onChange={(event) => set({ hours: event.target.value, ...(ownPrice ? {} : { price: wholePrice(card.rateNgwee, card.rateUnit as Unit, Number(event.target.value)) }) })} />
        </label>
      </div>
      {card.minHours && card.maxHours && <p id="bk-hours-help" className="text-xs text-ink/65">{t('booking.hours.range', { name: first, min: card.minHours, max: card.maxHours })}</p>}
      <fieldset>
        <legend className="text-sm font-medium text-ink">{t('booking.where')}</legend>
        <div className="mt-1 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm text-ink/80">{t('quickwork.task.province')}
            <select className={`${fieldClass} mt-1`} value={form.province} onChange={(event) => set({ province: event.target.value })}>
              <option value="">{t('quickwork.task.provinceChoose')}</option>
              {ZAMBIA_PROVINCES.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="block text-sm text-ink/80">{t('quickwork.task.town')}
            <input maxLength={120} className={`${fieldClass} mt-1`} value={form.town} onChange={(event) => set({ town: event.target.value })} />
          </label>
        </div>
        <label className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm text-ink">
          <input type="checkbox" className="h-5 w-5 accent-[#A8541F]" checked={form.remote} onChange={(event) => set({ remote: event.target.checked })} />{t('booking.remote')}
        </label>
      </fieldset>
      <div>
        <label className="block text-sm font-medium text-ink">{t('booking.price')}
          <input type="number" inputMode="decimal" min={MIN_PRICE_KWACHA} step="0.01" required className={`${fieldClass} mt-1`} value={form.price} onChange={(event) => { setOwnPrice(true); set({ price: event.target.value }); }} />
        </label>
      </div>
      <p className="text-xs text-ink/65">{t('booking.rateNote', { name: first, rate: rateLabel(card.rateNgwee, card.rateUnit as Unit) })}</p>
      <p className="text-sm text-ink/80">{t('agreement.stages')}</p>

      <section aria-labelledby="bk-agreement" className="rounded-xl border border-rule bg-ink/[0.02] p-4 text-sm text-ink/80">
        <h3 id="bk-agreement" className="mb-3 font-display text-lg text-ink">{t('booking.agreement.heading', { name: first })}</h3>
        <AgreementTerms priceNgwee={Number(form.price) > 0 ? Math.round(Number(form.price) * 100) : null} />
      </section>

      {needsPhone && (
        <div>
          <label htmlFor="bk-phone" className="block text-sm font-medium text-ink">{t('agreement.phone')}</label>
          <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel-national" aria-describedby="bk-phone-help" className={`${fieldClass} mt-1`} value={form.phone} onChange={(event) => set({ phone: event.target.value })} />
          <p id="bk-phone-help" className="mt-1 text-xs text-ink/65">{t('agreement.phone.help', { name: first })}</p>
        </div>
      )}
      <SignatureField id="bk-sign" value={form.signedName} onChange={(signedName) => { set({ signedName }); setSignMissing(false); }} missing={signMissing} />

      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} aria-disabled={create.isPending}>
          {create.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {create.isPending ? t('booking.sending') : t('booking.send')}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
      {isAgeRequired(create.error) ? <AgeConfirmation onConfirmed={() => create.reset()} /> : <Alert text={create.error?.data?.code === 'BAD_REQUEST' && !create.error.message.startsWith('QW_') ? t('quickwork.error.invalid') : codeText('booking', create.error)} />}
    </form>
  );
}

// ── Bookings tab ─────────────────────────────────────────────────────────────

function statusText(booking: Booking) {
  if (booking.expired) return t('bookings.status.expired');
  if (booking.disputed) return t('bookings.status.disputed');
  if (booking.status === 'cancelled' && booking.cancelledLate) return t('bookings.status.cancelledLate');
  return t(`bookings.status.${booking.status}` as CopyKey);
}

/** Statuses where money or work can still go wrong, so help stays one tap away. */
const LIVE_HELP: readonly string[] = ['accepted', 'started', 'done', 'completed', 'cancelled', 'no_show'];

/** Who sends money next, in one sentence. */
function nextStep({ agreement, role, status, otherName: name, depositAfterEnding, startsAt }: Booking): string | null {
  if (!agreement) return null;
  if (depositAfterEnding === 'disputed') return t('agreement.next.disputed', { amount: money(agreement.depositNgwee) });
  if (depositAfterEnding) return t(depositAfterEnding === 'keep' ? 'agreement.next.keep' : role === 'client' ? 'agreement.next.return.client' : 'agreement.next.return.talent', { amount: money(agreement.depositNgwee), name });
  if (status === 'accepted' && agreement.depositReceivedAt && new Date(agreement.depositReceivedAt) > new Date(startsAt)) return t('booking.error.QW_TIME_LAPSED');
  const client = role === 'client';
  if (status === 'accepted' && !agreement.depositReceivedAt) {
    const amount = money(agreement.depositNgwee);
    if (client) return agreement.depositPaidAt ? t('agreement.next.client.wait', { name }) : t('agreement.next.client.pay', { amount, name });
    return agreement.depositPaidAt ? t('agreement.next.talent.check', { amount }) : t('agreement.next.talent.wait', { amount });
  }
  if (status === 'completed' && agreement.balanceNgwee > 0) {
    return t(client ? 'agreement.next.balance.client' : 'agreement.next.balance.talent', { amount: money(agreement.balanceNgwee), name });
  }
  return null;
}

function BookingCard({ booking }: { booking: Booking }) {
  const utils = trpc.useUtils();
  const refresh = () => void utils.booking.mine.invalidate();
  const options = { onSettled: refresh };
  const respond = trpc.booking.respond.useMutation(options);
  const cancel = trpc.booking.cancel.useMutation(options);
  const start = trpc.booking.start.useMutation(options);
  const arrived = trpc.booking.confirmArrival.useMutation(options);
  const noShow = trpc.booking.noShow.useMutation(options);
  const withdraw = trpc.booking.withdrawNoShow.useMutation(options);
  const [askNoShow, setAskNoShow] = useState(false);
  const noShowRef = useRef<HTMLButtonElement>(null);
  const done = trpc.booking.done.useMutation(options);
  const complete = trpc.booking.complete.useMutation(options);
  const paid = trpc.booking.confirmPaid.useMutation(options);
  const deposit = trpc.booking.confirmDeposit.useMutation(options);
  const [signing, setSigning] = useState(false);
  const [signedName, setSignedName] = useState('');
  const [signMissing, setSignMissing] = useState(false);
  const signRef = useRef<HTMLButtonElement>(null);
  const [declining, setDeclining] = useState(false);
  const [note, setNote] = useState('');
  const [confirmCancel, setConfirmCancel] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const declineRef = useRef<HTMLButtonElement>(null);
  const busy = [respond, cancel, start, arrived, noShow, done, complete, paid, deposit, withdraw].some((m) => m.isPending);
  const failed = [respond, cancel, start, arrived, noShow, done, complete, paid, deposit, withdraw].filter((m) => m.error);
  const error = failed.find((m) => isAgeRequired(m.error))?.error ?? failed[0]?.error;
  const id = booking.id;
  const place = [booking.town, booking.province].filter(Boolean).join(', ') || (booking.remote ? t('quickwork.card.remote') : '');
  const can = booking.can;
  const act = (run: () => void) => () => { if (!busy) run(); };
  const agreement = booking.agreement;
  const next = nextStep(booking);

  return (
    <article aria-labelledby={`bk-${id}`} className="rounded-2xl border border-rule p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={`bk-${id}`} className="font-display text-lg text-ink">{booking.title}</h3>
        <span className="rounded-full border border-rule px-3 py-1 text-xs text-ink">{statusText(booking)}</span>
      </div>
      <p className="mt-1 text-sm text-ink/80">{booking.role === 'client' ? t('bookings.with.talent', { name: booking.otherName }) : t('bookings.with.client', { name: booking.otherName })}</p>
      <p className="mt-2 text-sm text-ink">{t('bookings.when', { date: when(booking.startsAt), hours: booking.hours })}{place ? ` · ${place}` : ''} · {agreement ? `K${money(booking.priceNgwee)}` : rateLabel(booking.priceNgwee, booking.priceUnit as Unit)}</p>
      <p className="mt-2 text-sm text-ink/80">{t('bookings.doneMeans', { text: booking.doneMeans })}</p>
      {booking.otherPhone && (
        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-ink">
          <Phone size={16} aria-hidden="true" className="text-[#0E5A47]" />
          <a href={`tel:${booking.otherPhone}`} className="underline decoration-rule underline-offset-4 hover:decoration-ink">{t('bookings.phone', { name: booking.otherName, phone: booking.otherPhone })}</a>
        </p>
      )}
      {booking.otherPhone && booking.otherPhoneUnchecked && <p className="mt-1 text-sm text-ink/80">{t(booking.role === 'client' ? 'agreement.phoneUnchecked.talent' : 'agreement.phoneUnchecked')}</p>}
      {next && <p className="mt-4 border-l-2 border-[#A8541F] pl-3 text-sm font-medium text-ink">{next}</p>}
      {booking.declineNote && <p className="mt-2 text-sm text-ink/80">{t('bookings.declineNote', { note: booking.declineNote })}</p>}
      <ul className="mt-2 space-y-0.5 text-xs text-ink/65">
        {agreement?.depositPaidAt && <li>{t('agreement.deposit.sent')}</li>}
        {agreement?.depositReceivedAt && <li>{t('agreement.deposit.received')}</li>}
        {booking.arrivalConfirmedAt && <li>{t('bookings.arrived')}</li>}
        {booking.clientPaidAt && <li>{t('bookings.paidClient')}</li>}
        {booking.talentReceivedAt && <li>{t('bookings.paidTalent')}</li>}
      </ul>
      {booking.status === 'paid' && <p className="mt-2 text-sm text-ink/80">{t('bookings.reviewsSoon')}</p>}

      <div className="mt-4 flex flex-wrap gap-2">
        {can.respond && !declining && !signing && (
          <>
            <button ref={signRef} type="button" className={primaryButton} onClick={() => setSigning(true)}>{t('bookings.action.accept')}</button>
            <button ref={declineRef} type="button" className={secondaryButton} onClick={() => setDeclining(true)}>{t('bookings.action.decline')}</button>
          </>
        )}
        {can.confirmDeposit && (
          // The talent's step leads only once the client says it was sent; until then it stays quiet.
          <button type="button" className={booking.role === 'client' || agreement?.depositPaidAt ? primaryButton : secondaryButton} onClick={act(() => deposit.mutate({ id }))}>{t(booking.role === 'client' ? 'agreement.action.sent' : 'agreement.action.received')}</button>
        )}
        {can.start && <button type="button" className={primaryButton} onClick={act(() => start.mutate({ id }))}>{t('bookings.action.start')}</button>}
        {can.confirmArrival && <button type="button" className={primaryButton} onClick={act(() => arrived.mutate({ id }))}>{t('bookings.action.arrived')}</button>}
        {can.done && <button type="button" className={primaryButton} onClick={act(() => done.mutate({ id }))}>{t('bookings.action.done')}</button>}
        {can.complete && <button type="button" className={primaryButton} onClick={act(() => complete.mutate({ id }))}>{t('bookings.action.complete')}</button>}
        {can.confirmPaid && (
          <button type="button" className={primaryButton} onClick={act(() => paid.mutate({ id }))}>{booking.role === 'client' ? t('bookings.action.paidClient') : t('bookings.action.paidTalent')}</button>
        )}
        {can.noShow && !askNoShow && <button ref={noShowRef} type="button" className={secondaryButton} onClick={() => setAskNoShow(true)}>{t('bookings.action.noShow')}</button>}
        {can.withdrawNoShow && <button type="button" className={secondaryButton} onClick={act(() => withdraw.mutate({ id }))}>{t('bookings.noShow.withdraw')}</button>}
        {can.cancel && !confirmCancel && !booking.expired && (
          <button ref={cancelRef} type="button" className={secondaryButton} onClick={() => setConfirmCancel(true)}>{can.cancelIsLate ? t('bookings.action.cancelLate') : t('bookings.action.cancel')}</button>
        )}
      </div>

      {signing && can.respond && (
        <form
          noValidate
          className="mt-4 space-y-4 rounded-xl border border-rule bg-ink/[0.02] p-4 text-sm text-ink/80"
          onSubmit={(event) => {
            event.preventDefault();
            const name = signedName.trim();
            setSignMissing(!isSignature(name));
            if (!isSignature(name)) { document.getElementById(`bk-sign-${id}`)?.focus(); return; }
            if (!busy) respond.mutate({ id, accept: true, signedName: name, agreementVersion: AGREEMENT_VERSION }, { onSuccess: () => setSigning(false) });
          }}
        >
          <h4 className="font-display text-lg text-ink">{t('booking.agreement.heading', { name: booking.otherName })}</h4>
          <div>
            <p className="font-medium text-ink">{t('agreement.details')}</p>
            <p className="mt-1 whitespace-pre-line">{booking.details}</p>
          </div>
          {agreement && <div><AgreementTerms priceNgwee={booking.priceNgwee} signedDeposit={agreement.depositNgwee} /></div>}
          <SignatureField id={`bk-sign-${id}`} value={signedName} onChange={(value) => { setSignedName(value); setSignMissing(false); }} missing={signMissing} />
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} aria-disabled={busy}>{t('agreement.sign.submit')}</button>
            <button type="button" className={secondaryButton} onClick={() => { setSigning(false); requestAnimationFrame(() => signRef.current?.focus()); }}>{t('booking.cancelForm')}</button>
          </div>
        </form>
      )}

      {agreement && !signing && (
        <details className="mt-4 text-sm text-ink/80">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-ink underline decoration-rule underline-offset-4">{t('agreement.read')}</summary>
          <div className="mt-2 rounded-xl border border-rule p-4">
            <p className="font-medium text-ink">{t('agreement.details')}</p>
            <p className="mb-4 mt-1 whitespace-pre-line">{booking.details}</p>
            <AgreementTerms priceNgwee={booking.priceNgwee} signedDeposit={agreement.depositNgwee} />
            <ul className="mt-4 space-y-1 border-t border-rule pt-4 text-ink">
              {agreement.clientSignedName && agreement.clientSignedAt && <li>{t('agreement.signedBy', { name: agreement.clientSignedName, date: when(agreement.clientSignedAt) })}</li>}
              {agreement.talentSignedName && agreement.talentSignedAt && <li>{t('agreement.signedBy', { name: agreement.talentSignedName, date: when(agreement.talentSignedAt) })}</li>}
            </ul>
          </div>
        </details>
      )}
      {agreement && LIVE_HELP.includes(booking.status) && (
        <p className="mt-2 text-sm"><Link to="/contact" className="inline-flex min-h-11 items-center text-[#8A4316] underline underline-offset-4">{t('agreement.help')}</Link></p>
      )}

      {declining && (
        <div className="mt-4">
          <label className="block text-sm font-medium text-ink">{t('bookings.action.declineNote')}
            <input maxLength={200} className={`${fieldClass} mt-1`} value={note} onChange={(event) => setNote(event.target.value)} />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={act(() => respond.mutate({ id, accept: false, note: note.trim() || undefined }, { onSuccess: () => setDeclining(false) }))}>{t('bookings.action.decline')}</button>
            <button type="button" className={secondaryButton} autoFocus onClick={() => { setDeclining(false); requestAnimationFrame(() => declineRef.current?.focus()); }}>{t('bookings.action.keep')}</button>
          </div>
        </div>
      )}
      {askNoShow && can.noShow && (
        <div role="alertdialog" aria-labelledby={`bk-noshow-${id}`} className="mt-4 rounded-xl border border-rule p-4">
          <p id={`bk-noshow-${id}`} className="text-sm text-ink">{t('bookings.noShow.confirm', { name: booking.otherName })}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={act(() => noShow.mutate({ id }, { onSettled: () => setAskNoShow(false) }))}>{t('bookings.noShow.yes')}</button>
            <button type="button" className={secondaryButton} autoFocus onClick={() => { setAskNoShow(false); requestAnimationFrame(() => noShowRef.current?.focus()); }}>{t('bookings.noShow.back')}</button>
          </div>
        </div>
      )}
      {confirmCancel && (
        <div role="alertdialog" aria-labelledby={`bk-cancel-${id}`} className="mt-4 rounded-xl border border-rule p-4">
          <p id={`bk-cancel-${id}`} className="text-sm text-ink">{t('bookings.action.cancelConfirm')}{agreement && booking.status === 'accepted' ? ` ${t('agreement.term.cancel')}` : ''}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primaryButton} onClick={act(() => cancel.mutate({ id }, { onSettled: () => setConfirmCancel(false) }))}>{t('bookings.action.cancelYes')}</button>
            <button type="button" className={secondaryButton} autoFocus onClick={() => { setConfirmCancel(false); requestAnimationFrame(() => cancelRef.current?.focus()); }}>{t('bookings.action.keep')}</button>
          </div>
        </div>
      )}
      {isAgeRequired(error) ? (
        <AgeConfirmation onConfirmed={() => [respond, cancel, start, arrived, noShow, done, complete, paid, deposit, withdraw].forEach((m) => m.reset())} />
      ) : (
        <Alert text={codeText('booking', error)} />
      )}
    </article>
  );
}

export function Bookings() {
  const mine = trpc.booking.mine.useQuery(undefined, { refetchOnWindowFocus: true });
  if (mine.isPending) return <p role="status" className="inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (mine.isError) return <Alert text={t('booking.error.generic')} />;
  const { asTalent, asClient } = mine.data;
  if (asTalent.length === 0 && asClient.length === 0) return <StateMessage title={t('bookings.empty')} />;
  return (
    <div className="space-y-10">
      {asTalent.length > 0 && (
        <section aria-labelledby="bk-as-talent">
          <h2 id="bk-as-talent" className="font-display text-2xl text-ink">{t('bookings.heading.talent')}</h2>
          <ul className="mt-4 grid gap-4 lg:grid-cols-2">{asTalent.map((booking) => <li key={booking.id}><BookingCard booking={booking} /></li>)}</ul>
        </section>
      )}
      {asClient.length > 0 && (
        <section aria-labelledby="bk-as-client">
          <h2 id="bk-as-client" className="font-display text-2xl text-ink">{t('bookings.heading.client')}</h2>
          <ul className="mt-4 grid gap-4 lg:grid-cols-2">{asClient.map((booking) => <li key={booking.id}><BookingCard booking={booking} /></li>)}</ul>
        </section>
      )}
    </div>
  );
}

/** How many bookings are waiting on the signed-in member, for the tab label. */
export function useBookingsWaiting() {
  const mine = trpc.booking.mine.useQuery(undefined, { staleTime: 60_000 });
  return mine.data?.waitingForMe ?? 0;
}
