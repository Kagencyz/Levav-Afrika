// PDR-0008 / PDR-0034: the payment state machine. Every status change is a
// conditional UPDATE that only moves forward, so webhooks, polling and retries
// can arrive in any order, any number of times, and the result is the same.
// Amounts come from the caller's server-side price, never from the browser.
import { createHash, randomUUID } from 'node:crypto';
import { and, eq, gt, inArray, lt, sql } from 'drizzle-orm';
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
  needs_review: ['initiated', 'pending', 'awaiting_approval'],
};

type SuccessHandler = (payment: { id: string; purpose: PaymentPurpose; subjectId: string | null; payerUserId: string; amountNgwee: number }) => Promise<void>;
const handlers = new Map<PaymentPurpose, SuccessHandler>();

/** What happens once a payment of this purpose succeeds (featured job, credits, booking…). Runs once per payment. */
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
  if (next === 'successful' && (result.amountNgwee !== row.amountNgwee || (result.currency && result.currency.toUpperCase() !== row.currency))) {
    next = 'needs_review';
    failureReason = 'AMOUNT_MISMATCH';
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
  if (next === 'successful') await handlers.get(row.purpose)?.({ id: row.id, purpose: row.purpose, subjectId: row.subjectId, payerUserId: row.payerUserId, amountNgwee: row.amountNgwee });
  return next;
}

async function applyPayout(reference: string, result: ProviderResult): Promise<Status | null> {
  const [row] = await db.select({ id: payouts.id, amountNgwee: payouts.amountNgwee, status: payouts.status }).from(payouts).where(eq(payouts.reference, reference)).limit(1);
  if (!row) return null;
  let next = (result.status === 'awaiting_approval' ? 'pending' : result.status) as Exclude<Status, 'awaiting_approval'>;
  let failureReason = result.failureReason;
  if (next === 'successful' && result.amountNgwee !== null && result.amountNgwee !== row.amountNgwee) {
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
  const sha = createHash('sha256').update(rawBody).digest('hex');
  const [seen] = await db.select({ id: paymentEvents.id }).from(paymentEvents).where(and(eq(paymentEvents.provider, live.name), eq(paymentEvents.payloadSha256, sha))).limit(1);
  if (seen) return { httpStatus: 200, outcome: 'duplicate' };

  let outcome = 'ignored';
  if (event.reference && event.kind === 'collection') {
    // Ask the provider for the current state rather than trusting the payload's order.
    const confirmed = (await live.getCollection(event.reference).catch(() => null)) ?? event.result;
    outcome = !confirmed ? 'unreadable' : (await applyPayment(event.reference, confirmed)) ? 'applied' : 'unchanged';
  } else if (event.reference && event.kind === 'transfer') {
    const confirmed = (await live.getPayout(event.reference).catch(() => null)) ?? event.result;
    outcome = !confirmed ? 'unreadable' : (await applyPayout(event.reference, confirmed)) ? 'applied' : 'unchanged';
  }
  await db
    .insert(paymentEvents)
    .values({ provider: live.name, eventType: event.type, reference: event.reference, payload: event.payload as object, payloadSha256: sha, outcome })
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
  const waitingPayments = await db
    .select({ reference: payments.reference })
    .from(payments)
    .where(and(inArray(payments.status, ['initiated', 'pending', 'awaiting_approval']), lt(payments.updatedAt, before), gt(payments.createdAt, from)))
    .limit(50);
  const waitingPayouts = await db
    .select({ reference: payouts.reference })
    .from(payouts)
    .where(and(inArray(payouts.status, ['initiated', 'pending']), lt(payouts.updatedAt, before), gt(payouts.createdAt, from)))
    .limit(50);
  let changed = 0;
  for (const { reference } of waitingPayments) {
    const result = await live.getCollection(reference).catch(() => null);
    if (result && (await applyPayment(reference, result))) changed += 1;
    else await db.update(payments).set({ updatedAt: sql`now()` }).where(eq(payments.reference, reference));
  }
  for (const { reference } of waitingPayouts) {
    const result = await live.getPayout(reference).catch(() => null);
    if (result && (await applyPayout(reference, result))) changed += 1;
    else await db.update(payouts).set({ updatedAt: sql`now()` }).where(eq(payouts.reference, reference));
  }
  return { checked: waitingPayments.length + waitingPayouts.length, changed };
}
