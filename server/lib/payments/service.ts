// PDR-0008 / PDR-0034: the payment state machine. Every status change is a
// conditional UPDATE that only moves forward, so webhooks, polling and retries
// can arrive in any order, any number of times, and the result is the same.
// Amounts come from the caller's server-side price, never from the browser.
import { createHash, randomUUID } from 'node:crypto';
import { and, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { paymentEvents, payments, payouts } from '../../../db/schema.js';
import { normaliseZambianMobile } from './money.js';
import { paymentProvider, paymentsConfig } from './provider.js';
import { PaymentError, type PaymentProvider, type ProviderResult } from './types.js';

export type PaymentPurpose = 'featured_job' | 'hire_credit' | 'subscription' | 'cv_extra' | 'quickwork_booking';
type Status = 'initiated' | 'pending' | 'awaiting_approval' | 'successful' | 'failed' | 'needs_review';

/** Which states a payment may move to each state from. Terminal states move nowhere. */
const FROM: Record<Status, Status[]> = {
  initiated: [],
  pending: ['initiated', 'awaiting_approval'],
  awaiting_approval: ['initiated', 'pending'],
  successful: ['initiated', 'pending', 'awaiting_approval'],
  failed: ['initiated', 'pending', 'awaiting_approval'],
  // 'failed' -> 'needs_review': money that arrives after Levav recorded a failure is never dropped.
  needs_review: ['initiated', 'pending', 'awaiting_approval', 'failed'],
};

/** The open transaction fulfilment runs in. Handlers must use it, never the global db: one connection, one commit. */
export type PaymentTx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type SuccessHandler = (payment: { id: string; purpose: PaymentPurpose; subjectId: string | null; payerUserId: string; amountNgwee: number }, tx: PaymentTx) => Promise<void>;
const handlers = new Map<PaymentPurpose, SuccessHandler>();

/**
 * What happens once a payment of this purpose succeeds (featured job, credits, booking…).
 * Delivered at least once and recorded once: if it throws, it is retried by the next
 * webhook or reconciliation until it succeeds. The handler receives the fulfilment
 * transaction and must write through it: its changes and fulfilled_at commit or roll
 * back together (exactly once for database effects), and it never needs a second
 * pool connection while holding one. Effects outside the database must be idempotent.
 */
export function onPaymentSuccessful(purpose: PaymentPurpose, handler: SuccessHandler) {
  handlers.set(purpose, handler);
}

export function newReference(prefix: 'pay' | 'out'): string {
  return `lv_${prefix}_${randomUUID().replace(/-/g, '')}`;
}

function requireProvider(provider?: PaymentProvider | null): PaymentProvider {
  const live = provider ?? paymentProvider();
  if (!live) throw new PaymentError('PAYMENTS_NOT_CONFIGURED');
  return live;
}

/**
 * Applies a provider result to a payment. A "successful" result whose amount or
 * currency differs from what Levav asked for is never trusted: it goes to review.
 * Returns the new status if this call changed the row, otherwise null.
 */
async function applyPayment(reference: string, result: ProviderResult): Promise<Status | null> {
  const [row] = await db
    .select({ id: payments.id, amountNgwee: payments.amountNgwee, currency: payments.currency, status: payments.status, purpose: payments.purpose, subjectId: payments.subjectId, payerUserId: payments.payerUserId })
    .from(payments)
    .where(eq(payments.reference, reference))
    .limit(1);
  if (!row) return null;
  let next: Status = result.status;
  let failureReason = result.failureReason;
  if (next === 'successful' && (result.amountNgwee !== row.amountNgwee || !result.currency || result.currency.toUpperCase() !== row.currency)) {
    next = 'needs_review';
    failureReason = 'AMOUNT_MISMATCH';
  } else if (next === 'successful' && row.status === 'failed') {
    next = 'needs_review';
    failureReason = 'LATE_SUCCESS';
  }
  if (next === row.status) return null;
  const now = new Date();
  const [changed] = await db
    .update(payments)
    .set({
      status: next,
      providerId: result.providerId ?? undefined,
      providerReference: result.providerReference ?? undefined,
      feeNgwee: result.feeNgwee ?? undefined,
      failureReason: failureReason ?? undefined,
      completedAt: next === 'successful' || next === 'failed' || next === 'needs_review' ? now : undefined,
      updatedAt: now,
    })
    .where(and(eq(payments.id, row.id), inArray(payments.status, FROM[next])))
    .returning({ id: payments.id });
  if (!changed) return null;
  if (next === 'successful') await fulfil(row.id);
  return next;
}

/**
 * Delivers what a successful payment paid for, once. Serialised per payment so
 * concurrent webhooks and reconciliation never run the handler twice at once;
 * fulfilled_at is set only after the handler returns, so a failure is retried.
 */
export async function fulfil(paymentId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`fulfil:${paymentId}`}))`);
    const [row] = await tx
      .select({ id: payments.id, purpose: payments.purpose, subjectId: payments.subjectId, payerUserId: payments.payerUserId, amountNgwee: payments.amountNgwee, status: payments.status, fulfilledAt: payments.fulfilledAt })
      .from(payments)
      .where(eq(payments.id, paymentId))
      .limit(1);
    if (!row || row.status !== 'successful' || row.fulfilledAt) return false;
    const handler = handlers.get(row.purpose);
    if (handler) await handler({ id: row.id, purpose: row.purpose, subjectId: row.subjectId, payerUserId: row.payerUserId, amountNgwee: row.amountNgwee }, tx);
    await tx.update(payments).set({ fulfilledAt: new Date() }).where(eq(payments.id, row.id));
    return true;
  });
}

async function applyPayout(reference: string, result: ProviderResult): Promise<Status | null> {
  const [row] = await db.select({ id: payouts.id, amountNgwee: payouts.amountNgwee, status: payouts.status }).from(payouts).where(eq(payouts.reference, reference)).limit(1);
  if (!row) return null;
  let next = (result.status === 'awaiting_approval' ? 'pending' : result.status) as Exclude<Status, 'awaiting_approval'>;
  let failureReason = result.failureReason;
  if (next === 'successful' && result.amountNgwee !== row.amountNgwee) {
    next = 'needs_review';
    failureReason = 'AMOUNT_MISMATCH';
  }
  if (next === row.status) return null;
  const now = new Date();
  const [changed] = await db
    .update(payouts)
    .set({
      status: next,
      providerId: result.providerId ?? undefined,
      providerReference: result.providerReference ?? undefined,
      feeNgwee: result.feeNgwee ?? undefined,
      failureReason: failureReason ?? undefined,
      completedAt: next === 'successful' || next === 'failed' || next === 'needs_review' ? now : undefined,
      updatedAt: now,
    })
    .where(and(eq(payouts.id, row.id), inArray(payouts.status, FROM[next].filter((s) => s !== 'awaiting_approval') as Array<Exclude<Status, 'awaiting_approval'>>)))
    .returning({ id: payouts.id });
  return changed ? next : null;
}

/** Starts a mobile-money payment. The caller supplies the server-side price. */
export async function startPayment(
  input: { payerUserId: string; purpose: PaymentPurpose; subjectId?: string | null; amountNgwee: number; phone: string },
  provider?: PaymentProvider | null,
) {
  const live = requireProvider(provider);
  if (!Number.isSafeInteger(input.amountNgwee) || input.amountNgwee <= 0) throw new PaymentError('PAYMENT_AMOUNT_INVALID');
  const { phone, operator } = normaliseZambianMobile(input.phone);
  const reference = newReference('pay');
  await db.insert(payments).values({
    reference,
    provider: live.name,
    purpose: input.purpose,
    subjectId: input.subjectId ?? null,
    payerUserId: input.payerUserId,
    amountNgwee: input.amountNgwee,
    phone,
    operator,
  });
  try {
    const result = await live.collectMobileMoney({ reference, amountNgwee: input.amountNgwee, phone, operator });
    await applyPayment(reference, result);
  } catch (error) {
    if (error instanceof PaymentError && error.retryable) {
      // It may have reached the provider: leave it pending; the status check settles it.
      await db.update(payments).set({ status: 'pending', updatedAt: new Date() }).where(and(eq(payments.reference, reference), eq(payments.status, 'initiated')));
    } else {
      const code = error instanceof PaymentError ? error.code : 'PAYMENT_ERROR';
      await db.update(payments).set({ status: 'failed', failureReason: code, completedAt: new Date(), updatedAt: new Date() }).where(and(eq(payments.reference, reference), eq(payments.status, 'initiated')));
      throw error;
    }
  }
  const [row] = await db.select({ reference: payments.reference, status: payments.status }).from(payments).where(eq(payments.reference, reference)).limit(1);
  return row!;
}

/** Sends money to a talent's mobile money. Callers decide when a payout is due. */
export async function startPayout(
  input: { recipientUserId: string; subjectId?: string | null; amountNgwee: number; phone: string; narration: string },
  provider?: PaymentProvider | null,
) {
  const live = requireProvider(provider);
  if (!provider && !paymentsConfig().payoutsEnabled) throw new PaymentError('PAYOUTS_NOT_CONFIGURED');
  if (!Number.isSafeInteger(input.amountNgwee) || input.amountNgwee <= 0) throw new PaymentError('PAYMENT_AMOUNT_INVALID');
  const { phone, operator } = normaliseZambianMobile(input.phone);
  const reference = newReference('out');
  await db.insert(payouts).values({
    reference,
    provider: live.name,
    subjectId: input.subjectId ?? null,
    recipientUserId: input.recipientUserId,
    amountNgwee: input.amountNgwee,
    phone,
    operator,
  });
  try {
    await applyPayout(reference, await live.payoutMobileMoney({ reference, amountNgwee: input.amountNgwee, phone, operator, narration: input.narration }));
  } catch (error) {
    if (error instanceof PaymentError && error.retryable) {
      await db.update(payouts).set({ status: 'pending', updatedAt: new Date() }).where(and(eq(payouts.reference, reference), eq(payouts.status, 'initiated')));
    } else {
      const code = error instanceof PaymentError ? error.code : 'PAYOUT_ERROR';
      await db.update(payouts).set({ status: 'failed', failureReason: code, completedAt: new Date(), updatedAt: new Date() }).where(and(eq(payouts.reference, reference), eq(payouts.status, 'initiated')));
      throw error;
    }
  }
  const [row] = await db.select({ reference: payouts.reference, status: payouts.status }).from(payouts).where(eq(payouts.reference, reference)).limit(1);
  return row!;
}

async function fulfilByReference(reference: string) {
  const [row] = await db.select({ id: payments.id, status: payments.status, fulfilledAt: payments.fulfilledAt }).from(payments).where(eq(payments.reference, reference)).limit(1);
  if (row && row.status === 'successful' && !row.fulfilledAt) await fulfil(row.id);
}

/** Postgres jsonb refuses \u0000; the audit copy drops it rather than losing the event. */
function storable(payload: unknown): object {
  return JSON.parse(JSON.stringify(payload ?? {}).replace(/\\u0000/g, '')) as object;
}

export interface WebhookOutcome {
  httpStatus: 200 | 400 | 401 | 503;
  outcome: string;
}

/**
 * A provider notification. Only signed payloads are read. Each one is recorded
 * once; the status it reports is checked with the provider before it is applied.
 */
export async function handleWebhook(rawBody: string, signature: string | undefined, provider?: PaymentProvider | null): Promise<WebhookOutcome> {
  const live = provider ?? paymentProvider();
  if (!live) return { httpStatus: 503, outcome: 'payments_off' };
  if (!live.verifyWebhook(rawBody, signature)) return { httpStatus: 401, outcome: 'bad_signature' };
  let event;
  try {
    event = live.parseWebhook(rawBody);
  } catch {
    return { httpStatus: 400, outcome: 'unreadable' };
  }
  // One row per real event: re-serialised copies of a signed body are the same event.
  const dataId = (event.payload as { data?: { id?: unknown } } | null)?.data?.id;
  const identity = JSON.stringify([event.type, event.reference, event.result?.status ?? null, event.result?.providerId ?? null, typeof dataId === 'string' || typeof dataId === 'number' ? String(dataId) : null]);
  const sha = createHash('sha256').update(identity).digest('hex');
  const [seen] = await db.select({ id: paymentEvents.id }).from(paymentEvents).where(and(eq(paymentEvents.provider, live.name), eq(paymentEvents.payloadSha256, sha))).limit(1);
  if (seen) {
    // Still deliver a payment whose earlier fulfilment failed.
    if (event.kind === 'collection' && event.reference) await fulfilByReference(event.reference);
    return { httpStatus: 200, outcome: 'duplicate' };
  }

  let outcome = 'ignored';
  if (event.reference && (event.kind === 'collection' || event.kind === 'transfer')) {
    // Never act on the notice alone: apply only what Lenco confirms now. If Lenco cannot
    // be asked, answer 503 so the notice is retried later; nothing is applied meanwhile.
    const confirmed = event.kind === 'collection'
      ? await live.getCollection(event.reference).catch(() => undefined)
      : await live.getPayout(event.reference).catch(() => undefined);
    if (confirmed === undefined) return { httpStatus: 503, outcome: 'unconfirmed' };
    if (confirmed === null) {
      outcome = 'unknown_reference';
    } else {
      const changed = event.kind === 'collection' ? await applyPayment(event.reference, confirmed) : await applyPayout(event.reference, confirmed);
      outcome = changed ? 'applied' : 'unchanged';
      if (event.kind === 'collection') await fulfilByReference(event.reference);
    }
  }
  await db
    .insert(paymentEvents)
    .values({ provider: live.name, eventType: event.type, reference: event.reference, payload: storable(event.payload), payloadSha256: sha, outcome })
    .onConflictDoNothing();
  return { httpStatus: 200, outcome };
}

/**
 * Settles payments and payouts still waiting after two minutes (a missed or
 * delayed webhook). Looks back seven days. Run by a scheduled job.
 */
export async function reconcile(provider?: PaymentProvider | null, now = new Date()) {
  const live = requireProvider(provider);
  const from = new Date(now.getTime() - 7 * 24 * 3600_000);
  const before = new Date(now.getTime() - 2 * 60_000);
  const notReceivedAfter = 30 * 60_000;
  const waitingPayments = await db
    .select({ reference: payments.reference, createdAt: payments.createdAt })
    .from(payments)
    .where(and(
      gt(payments.createdAt, from),
      lt(payments.updatedAt, before),
      // Still open, or failed in the last day (a late success must reach review, not vanish).
      or(
        inArray(payments.status, ['initiated', 'pending', 'awaiting_approval']),
        and(eq(payments.status, 'failed'), gt(payments.createdAt, new Date(now.getTime() - 24 * 3600_000))),
      ),
    ))
    .limit(50);
  const waitingPayouts = await db
    .select({ reference: payouts.reference })
    .from(payouts)
    .where(and(inArray(payouts.status, ['initiated', 'pending']), lt(payouts.updatedAt, before), gt(payouts.createdAt, from)))
    .limit(50);
  const unfulfilled = await db
    .select({ id: payments.id })
    .from(payments)
    .where(and(eq(payments.status, 'successful'), isNull(payments.fulfilledAt)))
    .limit(50);
  let changed = 0;
  for (const { reference, createdAt } of waitingPayments) {
    const result = await live.getCollection(reference).catch(() => undefined);
    if (result === null && now.getTime() - createdAt.getTime() > notReceivedAfter) {
      // The provider has no record of it: it never started. A late success still reaches review.
      const [closed] = await db
        .update(payments)
        .set({ status: 'failed', failureReason: 'PAYMENT_NOT_RECEIVED', completedAt: now, updatedAt: now })
        .where(and(eq(payments.reference, reference), inArray(payments.status, ['initiated', 'pending', 'awaiting_approval'])))
        .returning({ id: payments.id });
      if (closed) changed += 1;
      else await db.update(payments).set({ updatedAt: sql`now()` }).where(eq(payments.reference, reference));
    } else if (result && (await applyPayment(reference, result))) {
      changed += 1;
    } else {
      await db.update(payments).set({ updatedAt: sql`now()` }).where(eq(payments.reference, reference));
    }
  }
  for (const { reference } of waitingPayouts) {
    const result = await live.getPayout(reference).catch(() => null);
    if (result && (await applyPayout(reference, result))) changed += 1;
    else await db.update(payouts).set({ updatedAt: sql`now()` }).where(eq(payouts.reference, reference));
  }
  let delivered = 0;
  for (const { id } of unfulfilled) {
    if (await fulfil(id).catch(() => false)) delivered += 1;
  }
  return { checked: waitingPayments.length + waitingPayouts.length, changed, delivered };
}
