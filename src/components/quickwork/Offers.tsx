// PDR-0063: QuickOffer. A talent answers a posted task with a price, a start and a message; the client
// compares and chooses. The server decides every step and checks each one again.
import { useRef, useState } from 'react';
import { Link } from 'react-router';
import { Loader2 } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { AGREEMENT_VERSION, MIN_PRICE_KWACHA, isSignature } from '@api/lib/quickworkAgreement';
import { CheckedSeal } from '@/components/brand/CheckedSeal';
import { AgeConfirmation, isAgeRequired } from '@/components/AgeConfirmation';
import { PersonPhoto } from '@/components/profile/PersonPhoto';
import { fieldClass, primaryButton, secondaryButton } from '@/components/jobs/jobUi';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { AgreementTerms, Alert, PhoneCheck, SignatureField, codeText, money, rateLabel, when, wholePrice } from '@/components/quickwork/Booking';
import { t, type CopyKey } from '@/copy';
import { trpc } from '@/providers/trpc';

type Outputs = inferRouterOutputs<AppRouter>;
type Task = Outputs['quickwork']['browseTasks']['items'][number];
type MyOffer = Outputs['offers']['mine'][number];
type Offer = Outputs['offers']['onMyTasks'][number];

const firstOf = (name: string) => name.split(' ')[0] ?? name;
const sheetClass = 'max-h-[92vh] overflow-y-auto bg-paper px-4 pt-6 sm:mx-auto sm:max-w-2xl sm:rounded-t-2xl sm:px-8';
const bookingsLink = 'inline-flex min-h-11 items-center font-medium text-[#8A4316] underline underline-offset-4';

function errorText(error: Parameters<typeof codeText>[1]) {
  return error?.data?.code === 'BAD_REQUEST' && !error.message?.startsWith('QW_') ? t('quickwork.error.invalid') : codeText('booking', error);
}

/** Date and time in Lusaka, for the form. */
function lusakaParts(at: Date | string) {
  const local = new Date(new Date(at).getTime() + 2 * 3_600_000).toISOString();
  return { date: local.slice(0, 10), time: local.slice(11, 16) };
}

// ── The talent's side ────────────────────────────────────────────────────────

/** On a task a talent is reading: send an offer, or see and change the one already sent. */
export function OfferOnTask({ task }: { task: Task }) {
  const utils = trpc.useUtils();
  const mine = trpc.offers.mine.useQuery();
  const [open, setOpen] = useState(false);
  const [asking, setAsking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const withdraw = trpc.offers.withdraw.useMutation({ onSettled: () => { setAsking(false); void utils.offers.mine.invalidate(); } });
  if (!mine.data) return mine.isError ? <Alert text={t('booking.error.generic')} /> : null;
  const offer = mine.data.find((item) => item.taskId === task.id);
  const live = offer && ['sent', 'lapsed', 'chosen', 'agreed'].includes(offer.state) ? offer : null;
  return (
    <>
      {live && (
        <div className="mb-3 rounded-xl bg-[#D8EDE3] p-4 text-ink">
          <p className="text-sm font-medium">{t('offer.heading')} · {t(`offer.state.${live.state}` as CopyKey)}</p>
          <p className="mt-1 font-display text-lg">{t('offer.mine.line', { amount: money(live.priceNgwee), date: when(live.startsAt) })}</p>
          {(live.state === 'chosen' || live.state === 'agreed') && <Link to="/quickwork?tab=bookings" className={bookingsLink}>{t('offer.openBookings')}</Link>}
        </div>
      )}
      {(!live || live.state === 'sent' || live.state === 'lapsed') && !asking && (
        <div className="flex flex-wrap gap-2">
          <button ref={trigger} type="button" className={live ? secondaryButton : primaryButton} onClick={() => setOpen(true)}>{t(live ? 'offer.change' : 'offer.send')}</button>
          {live && <button type="button" className={secondaryButton} onClick={() => setAsking(true)}>{t('offer.withdraw')}</button>}
        </div>
      )}
      {asking && live && (
        <div role="alertdialog" aria-labelledby={`of-w-${live.id}`} className="rounded-xl border border-rule p-4">
          <p id={`of-w-${live.id}`} className="text-sm text-ink">{t('offer.withdraw.confirm')}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" className={primaryButton} aria-disabled={withdraw.isPending} onClick={() => !withdraw.isPending && withdraw.mutate({ id: live.id })}>{t('offer.withdraw.yes')}</button>
            <button type="button" className={secondaryButton} autoFocus onClick={() => { setAsking(false); requestAnimationFrame(() => trigger.current?.focus()); }}>{t('offer.back')}</button>
          </div>
        </div>
      )}
      <Alert text={errorText(withdraw.error)} />
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className={sheetClass} onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }}>
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="font-display text-2xl text-ink">{t('offer.heading')}</SheetTitle>
            <SheetDescription className="text-base text-ink/80">{task.title}</SheetDescription>
          </SheetHeader>
          {open && <OfferForm task={task} offer={offer ?? null} onClose={() => setOpen(false)} />}
        </SheetContent>
      </Sheet>
    </>
  );
}

function OfferForm({ task, offer, onClose }: { task: Task; offer: MyOffer | null; onClose: () => void }) {
  const utils = trpc.useUtils();
  const start = offer && new Date(offer.startsAt) > new Date() ? lusakaParts(offer.startsAt) : { date: task.startsOn, time: '09:00' };
  const [form, setForm] = useState({ price: offer ? String(offer.priceNgwee / 100) : wholePrice(task.budgetNgwee, task.budgetUnit, task.hours), ...start, message: offer?.message ?? '' });
  const [wrong, setWrong] = useState<'price' | 'message' | null>(null);
  const send = trpc.offers.send.useMutation({ onSettled: () => void utils.offers.mine.invalidate() });
  const set = (patch: Partial<typeof form>) => { setForm((now) => ({ ...now, ...patch })); setWrong(null); if (send.error) send.reset(); };
  const changing = offer?.state === 'sent' || offer?.state === 'lapsed';
  if (send.isSuccess) {
    return (
      <div className="mt-6 pb-6">
        <p role="status" className="text-base text-ink">{t('offer.sent')}</p>
        <button type="button" autoFocus className={`${primaryButton} mt-4`} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
    );
  }
  return (
    <form
      noValidate
      className="mt-5 space-y-5 pb-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (send.isPending) return;
        const problem = !(Number(form.price) >= MIN_PRICE_KWACHA) ? 'price' : form.message.trim().length < 20 ? 'message' : null;
        setWrong(problem);
        if (problem) { document.getElementById(`of-${problem}`)?.focus(); return; }
        send.mutate({ taskId: task.id, price: Number(form.price), date: form.date, time: form.time, message: form.message });
      }}
    >
      <p className="rounded-xl bg-[#FBE3D0] px-4 py-3 font-medium text-ink">{t('offer.budget', { amount: rateLabel(task.budgetNgwee, task.budgetUnit) })}</p>
      <div>
        <label htmlFor="of-price" className="block text-sm font-medium text-ink">{t('offer.price')}</label>
        <input id="of-price" type="number" inputMode="decimal" min={MIN_PRICE_KWACHA} step="0.01" aria-describedby="of-price-help" aria-invalid={wrong === 'price' || undefined} className={`${fieldClass} mt-1`} value={form.price} onChange={(event) => set({ price: event.target.value })} />
        <p id="of-price-help" className={`mt-1 text-sm ${wrong === 'price' ? 'font-medium text-[#8A4316]' : 'text-ink/65'}`}>{t(wrong === 'price' ? 'booking.error.QW_PRICE_MIN' : 'offer.price.help')}</p>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-ink">{t('offer.date')}
          <input type="date" required className={`${fieldClass} mt-1`} value={form.date} onChange={(event) => set({ date: event.target.value })} />
        </label>
        <label className="block text-sm font-medium text-ink">{t('offer.time')}
          <input type="time" required className={`${fieldClass} mt-1`} value={form.time} onChange={(event) => set({ time: event.target.value })} />
        </label>
      </div>
      <div>
        <label htmlFor="of-message" className="block text-sm font-medium text-ink">{t('offer.message')}</label>
        <textarea id="of-message" rows={5} maxLength={600} aria-describedby="of-message-help" aria-invalid={wrong === 'message' || undefined} className={`${fieldClass} mt-1`} value={form.message} onChange={(event) => set({ message: event.target.value })} />
        <p id="of-message-help" className={`mt-1 text-sm ${wrong === 'message' ? 'font-medium text-[#8A4316]' : 'text-ink/65'}`}>{t(wrong === 'message' ? 'booking.error.QW_OFFER_MESSAGE' : 'offer.message.help')}</p>
      </div>
      <p className="text-sm font-medium text-[#0E5A47]">{t('offer.private')} {t('offer.choose.photo')}</p>
      {isAgeRequired(send.error) ? <AgeConfirmation onConfirmed={() => send.reset()} /> : <Alert text={errorText(send.error)} />}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} aria-disabled={send.isPending}>
          {send.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t(send.isPending ? 'offer.sending' : changing ? 'offer.update' : 'offer.submit')}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
    </form>
  );
}

/** Every offer the talent has sent, including on tasks that have since closed. */
export function MyOffers() {
  const mine = trpc.offers.mine.useQuery();
  if (!mine.data?.length) return null;
  return (
    <section aria-labelledby="of-mine" className="mb-8">
      <h2 id="of-mine" className="font-display text-2xl text-ink">{t('offer.mine.heading')}</h2>
      <ul className="mt-3 divide-y divide-rule rounded-2xl border border-rule">
        {mine.data.map((offer) => (
          <li key={offer.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-5 py-4">
            <div className="min-w-0">
              <p className="break-words font-medium text-ink">{offer.taskTitle}</p>
              <p className="text-sm text-ink/80">{t('offer.mine.line', { amount: money(offer.priceNgwee), date: when(offer.startsAt) })}</p>
            </div>
            {offer.state === 'chosen' || offer.state === 'agreed'
              ? <Link to="/quickwork?tab=bookings" className={bookingsLink}>{t(`offer.state.${offer.state}` as CopyKey)}</Link>
              : <span className="text-sm text-ink/80">{t(`offer.state.${offer.state}` as CopyKey)}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ── The client's side ────────────────────────────────────────────────────────

/** The offers on one of the client's own open tasks. */
export function OffersOnTask({ task }: { task: Task }) {
  const taskId = task.id;
  const all = trpc.offers.onMyTasks.useQuery(undefined, { refetchOnWindowFocus: true });
  if (all.isError) return <Alert text={t('booking.error.generic')} />;
  if (!all.data) return null;
  const offers = all.data.filter((offer) => offer.taskId === taskId && offer.state !== 'declined');
  const chosen = offers.find((offer) => offer.state === 'chosen');
  if (offers.length === 0) return <p className="text-sm text-ink/80">{t('offer.list.none')}</p>;
  return (
    <section id={`of-list-${taskId}`} tabIndex={-1} aria-label={t('offer.list.heading')} className="focus:outline-none">
      <p className="font-display text-lg text-ink">{offers.length === 1 ? t('offer.list.count.one') : t('offer.list.count', { count: offers.length })}</p>
      {chosen
        ? <p role="status" className="mt-1 text-sm text-ink/80"><span className="font-medium text-ink">{t('offer.waiting', { name: firstOf(chosen.name) })}.</span> {t('offer.waiting.help', { name: firstOf(chosen.name) })}</p>
        : offers.length > 1 && <p className="mt-1 text-sm text-ink/65">{t('offer.list.order')}</p>}
      <ul className="mt-3 space-y-3">
        {offers.map((offer) => <li key={offer.id}><OfferCard task={task} offer={offer} locked={Boolean(chosen)} /></li>)}
      </ul>
    </section>
  );
}

function OfferCard({ task, offer, locked }: { task: Task; offer: Offer; locked: boolean }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const first = firstOf(offer.name);
  return (
    <article aria-label={offer.name} className={`rounded-2xl border p-4 ${offer.state === 'chosen' ? 'border-[#0E5A47] bg-[#D8EDE3]' : 'border-rule bg-white'}`}>
      <div className="flex items-start gap-3">
        <PersonPhoto name={offer.name} photoUrl={offer.photoUrl} />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-2 font-display text-lg leading-tight text-ink"><span className="break-words">{offer.name}</span><span className="inline-flex items-center gap-1 font-sans text-sm font-medium text-[#0E5A47]"><CheckedSeal size={20} />{t('quickwork.card.verified')}</span></p>
          <p className="mt-1 text-sm text-ink/80">{[offer.roleName, offer.completed === 0 ? t('offer.completed.none') : offer.completed === 1 ? t('offer.completed.one') : t('offer.completed', { count: offer.completed })].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <p className="mt-3 whitespace-pre-line break-words text-base text-ink">{offer.message}</p>
      <p className="mt-3 font-medium text-ink">{t('offer.mine.line', { amount: money(offer.priceNgwee), date: when(offer.startsAt) })}</p>
      {offer.state === 'chosen'
        ? <Link to="/quickwork?tab=bookings" className={bookingsLink}>{t('offer.openBookings')}</Link>
        : offer.state === 'closed' ? <p className="mt-2 text-sm text-ink/80">{t('offer.lapsed.over')}</p>
        : offer.state === 'lapsed' ? <p className="mt-2 text-sm text-ink/80">{t('offer.lapsed.client', { name: first })}</p>
        : !locked && <button ref={trigger} type="button" className={`${primaryButton} mt-4 w-full sm:w-auto`} onClick={() => setOpen(true)}>{t('offer.choose', { name: first })}</button>}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className={sheetClass}
          // Once someone is chosen their button is gone, so focus goes to the list that says who.
          onCloseAutoFocus={(event) => { event.preventDefault(); (trigger.current ?? document.getElementById(`of-list-${task.id}`))?.focus(); }}
        >
          <SheetHeader className="p-0 text-left">
            <SheetTitle className="font-display text-2xl text-ink">{t('booking.agreement.heading', { name: offer.name })}</SheetTitle>
            <SheetDescription className="text-base text-ink/80">{t('offer.mine.line', { amount: money(offer.priceNgwee), date: when(offer.startsAt) })}</SheetDescription>
          </SheetHeader>
          {open && <ChooseForm task={task} offer={offer} first={first} onClose={() => setOpen(false)} />}
        </SheetContent>
      </Sheet>
    </article>
  );
}

function ChooseForm({ task, offer, first, onClose }: { task: Task; offer: Offer; first: string; onClose: () => void }) {
  const utils = trpc.useUtils();
  const phone = trpc.phone.status.useQuery();
  const [signedName, setSignedName] = useState('');
  const [number, setNumber] = useState('');
  const [missing, setMissing] = useState(false);
  const [sent, setSent] = useState(false);
  // What was on screen when the sheet opened. If the offer changes underneath, the server refuses the signature.
  const [seen] = useState({ priceNgwee: offer.priceNgwee, startsAt: offer.startsAt });
  const choose = trpc.booking.chooseOffer.useMutation({
    onSuccess: () => setSent(true),
    onSettled: () => { void utils.booking.mine.invalidate(); void utils.offers.onMyTasks.invalidate(); },
  });
  if (sent) {
    return (
      <div className="mt-6 pb-6">
        <p role="status" className="text-base text-ink">{t('offer.chosen', { name: first })}</p>
        <button type="button" autoFocus className={`${primaryButton} mt-4`} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
    );
  }
  if (phone.isPending) return <p role="status" className="mt-6 inline-flex items-center gap-2 text-sm text-ink/65"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />{t('quickwork.loading')}</p>;
  if (!phone.data) return <div className="mt-6"><Alert text={t('phone.error.generic')} /></div>;
  const needsPhone = !phone.data.verified && !phone.data.available;
  if (!phone.data.verified && !needsPhone) return <div className="mt-6 pb-6"><PhoneCheck /></div>;
  return (
    <form
      noValidate
      className="mt-5 space-y-5 pb-6 text-sm text-ink/80"
      onSubmit={(event) => {
        event.preventDefault();
        if (choose.isPending) return;
        const name = signedName.trim();
        setMissing(!isSignature(name));
        if (!isSignature(name)) { document.getElementById(`of-sign-${offer.id}`)?.focus(); return; }
        choose.mutate({ offerId: offer.id, ...seen, signedName: name, agreementVersion: AGREEMENT_VERSION, phone: needsPhone ? number : undefined });
      }}
    >
      <p className="text-base text-ink">{t('offer.choose.body', { name: first })}</p>
      <section aria-labelledby={`of-work-${offer.id}`} className="rounded-xl border border-rule bg-white p-4 text-ink">
        <h3 id={`of-work-${offer.id}`} className="font-display text-lg">{t('offer.choose.work')}: {task.title}</h3>
        <p className="mt-1">{t('bookings.when', { date: when(seen.startsAt), hours: task.hours })} · {task.remote ? t('quickwork.card.remote') : [task.town, task.province].filter(Boolean).join(', ')}</p>
        <p className="mt-2 whitespace-pre-line">{task.details}</p>
        <p className="mt-2 font-medium">{t('bookings.doneMeans', { text: task.doneMeans })}</p>
      </section>
      <div className="rounded-xl border border-rule bg-ink/[0.02] p-4"><AgreementTerms priceNgwee={seen.priceNgwee} /></div>
      {needsPhone && (
        <div>
          <label htmlFor={`of-phone-${offer.id}`} className="block text-sm font-medium text-ink">{t('agreement.phone')}</label>
          <input id={`of-phone-${offer.id}`} type="tel" inputMode="tel" autoComplete="tel-national" aria-describedby={`of-phone-${offer.id}-help`} className={`${fieldClass} mt-1`} value={number} onChange={(event) => setNumber(event.target.value)} />
          <p id={`of-phone-${offer.id}-help`} className="mt-1 text-xs text-ink/65">{t('agreement.phone.help', { name: first })}</p>
        </div>
      )}
      <SignatureField id={`of-sign-${offer.id}`} value={signedName} onChange={(value) => { setSignedName(value); setMissing(false); }} missing={missing} />
      {isAgeRequired(choose.error) ? <AgeConfirmation onConfirmed={() => choose.reset()} /> : <Alert text={errorText(choose.error)} />}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={primaryButton} aria-disabled={choose.isPending}>
          {choose.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {t(choose.isPending ? 'booking.sending' : 'offer.choose.submit', { name: first })}
        </button>
        <button type="button" className={secondaryButton} onClick={onClose}>{t('booking.cancelForm')}</button>
      </div>
    </form>
  );
}

/** How many of the member's open tasks have offers to look at, for the tab and the notices page. */
export function useTasksWithOffers() {
  const all = trpc.offers.onMyTasks.useQuery(undefined, { staleTime: 60_000 });
  const rows = all.data ?? [];
  const settled = new Set(rows.filter((offer) => offer.state === 'chosen' || offer.state === 'agreed').map((offer) => offer.taskId));
  return new Set(rows.filter((offer) => offer.state === 'sent' && !settled.has(offer.taskId)).map((offer) => offer.taskId)).size;
}
