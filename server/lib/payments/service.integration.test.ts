/**
 * PDR-0034 payment state machine against a real, fully migrated Postgres as
 * the restricted `levav_app` role, with a fake provider. Tested: server-priced
 * payments, approval on the phone, webhooks applied once and only forward,
 * duplicates and out-of-order notices, amount mismatches held for review,
 * network failures settled by reconciliation, refusals, payouts, the
 * success handler running exactly once, members reading only their own
 * payments, and the audit trail being insert-only.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { sql } from 'drizzle-orm';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { handleWebhook, onPaymentSuccessful, reconcile, startPayment, startPayout } from './service.js';
import { PaymentError, type PaymentProvider, type ProviderResult } from './types.js';
import { paymentsRouter } from '../../routes/payments.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;

/** A provider whose answers the test controls. */
class FakeProvider implements PaymentProvider {
  readonly name = 'fake';
  states = new Map<string, ProviderResult>();
  collectAnswer: ProviderResult | PaymentError = result('awaiting_approval', null);
  calls: string[] = [];
  async collectMobileMoney(input: { reference: string; amountNgwee: number }) {
    this.calls.push(`collect:${input.reference}`);
    if (this.collectAnswer instanceof PaymentError) throw this.collectAnswer;
    const answer = { ...this.collectAnswer, amountNgwee: this.collectAnswer.amountNgwee ?? input.amountNgwee };
    this.states.set(input.reference, answer);
    return answer;
  }
  async getCollection(reference: string) {
    return this.states.get(reference) ?? null;
  }
  async payoutMobileMoney(input: { reference: string; amountNgwee: number }) {
    const answer = result('pending', input.amountNgwee);
    this.states.set(input.reference, answer);
    return answer;
  }
  async getPayout(reference: string) {
    return this.states.get(reference) ?? null;
  }
  verifyWebhook(_raw: string, signature: string | undefined) {
    return signature === 'valid';
  }
  parseWebhook(raw: string) {
    const payload = JSON.parse(raw) as { event: string; data: { reference: string; status: ProviderResult['status']; amount: number } };
    const kind = payload.event.startsWith('collection.') ? 'collection' as const : payload.event.startsWith('transfer.') ? 'transfer' as const : 'other' as const;
    return { type: payload.event, kind, reference: payload.data.reference ?? null, result: kind === 'other' ? null : result(payload.data.status, payload.data.amount), payload };
  }
}

function result(status: ProviderResult['status'], amountNgwee: number | null): ProviderResult {
  return { status, providerId: 'p1', providerReference: 'L-1', amountNgwee, currency: 'ZMW', feeNgwee: null, failureReason: status === 'failed' ? 'Declined' : null };
}

const statusOf = async (reference: string, table = 'payments') => (await admin!.query(`select status::text, failure_reason from public.${table} where reference = $1`, [reference])).rows[0];
const notice = (event: string, reference: string, status: string, amount: number, extra = '') =>
  JSON.stringify({ event, data: { reference, status, amount }, extra });

describe.runIf(enabled)('payments against Postgres as levav_app', () => {
  let payer: { userId: string; email: string; accessLevel: 'standard' };
  let other: { userId: string; email: string; accessLevel: 'standard' };
  let fake: FakeProvider;
  const fulfilled: string[] = [];
  const delivered: string[] = [];
  let failNext = false;
  let hireCredits = 0;
  const tag = crypto.randomUUID().slice(0, 8);

  beforeAll(async () => {
    const make = async (key: string) => {
      const email = `pay-${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
      return { userId: rows[0]!.id, email, accessLevel: 'standard' as const };
    };
    payer = await make('payer');
    other = await make('other');
    onPaymentSuccessful('featured_job', async (payment) => { fulfilled.push(payment.id); });
    // Writes through the fulfilment transaction, as handlers must.
    onPaymentSuccessful('hire_credit', async (_payment, tx) => {
      await tx.execute(sql`select 1`);
      hireCredits += 1;
    });
    onPaymentSuccessful('subscription', async (payment) => {
      if (failNext) {
        failNext = false;
        throw new Error('delivery down');
      }
      delivered.push(payment.id);
    });
  });
  beforeEach(() => {
    fake = new FakeProvider();
  });
  afterAll(async () => {
    await admin?.end();
    await app?.end();
  });

  it('refuses when payments are switched off, a bad phone or a bad amount', async () => {
    await expect(startPayment({ payerUserId: payer.userId, purpose: 'featured_job', amountNgwee: 5000, phone: '0971234567' }, null)).rejects.toMatchObject({ code: expect.stringMatching(/PAYMENTS_NOT_CONFIGURED/) });
    await expect(startPayment({ payerUserId: payer.userId, purpose: 'featured_job', amountNgwee: 5000, phone: '0211234567' }, fake)).rejects.toMatchObject({ code: 'PAYMENT_PHONE_INVALID' });
    await expect(startPayment({ payerUserId: payer.userId, purpose: 'featured_job', amountNgwee: 0, phone: '0971234567' }, fake)).rejects.toMatchObject({ code: 'PAYMENT_AMOUNT_INVALID' });
  });

  it('waits for approval on the phone, applies a signed webhook once, and fulfils once', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'featured_job', amountNgwee: 15000, phone: '+260 97 123 4567' }, fake);
    expect(started.status).toBe('awaiting_approval');
    fake.states.set(started.reference, result('successful', 15000));
    const body = notice('collection.successful', started.reference, 'successful', 15000);
    await expect(handleWebhook(body, 'forged', fake)).resolves.toMatchObject({ httpStatus: 401 });
    expect((await statusOf(started.reference)).status).toBe('awaiting_approval');
    await expect(handleWebhook(body, 'valid', fake)).resolves.toMatchObject({ httpStatus: 200, outcome: 'applied' });
    await expect(handleWebhook(body, 'valid', fake)).resolves.toMatchObject({ httpStatus: 200, outcome: 'duplicate' });
    expect((await statusOf(started.reference)).status).toBe('successful');
    expect(fulfilled.filter((id) => id)).toHaveLength(1);
    // A late "pending" notice never moves a finished payment backwards.
    fake.states.set(started.reference, result('pending', 15000));
    await handleWebhook(notice('collection.failed', started.reference, 'pending', 15000, 'late'), 'valid', fake);
    expect((await statusOf(started.reference)).status).toBe('successful');
    expect(fulfilled).toHaveLength(1);
  });

  it('holds a "successful" payment for the wrong amount for review, and does not fulfil it', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'featured_job', amountNgwee: 15000, phone: '0961234567' }, fake);
    fake.states.set(started.reference, result('successful', 100));
    await handleWebhook(notice('collection.successful', started.reference, 'successful', 100), 'valid', fake);
    expect(await statusOf(started.reference)).toMatchObject({ status: 'needs_review', failure_reason: 'AMOUNT_MISMATCH' });
    expect(fulfilled).toHaveLength(1);
  });

  it('settles a payment whose request timed out, by reconciliation', async () => {
    fake.collectAnswer = new PaymentError('PAYMENT_PROVIDER_UNREACHABLE', true);
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0951234567' }, fake);
    expect(started.status).toBe('pending');
    fake.states.set(started.reference, result('successful', 2500));
    await admin!.query(`update public.payments set updated_at = now() - interval '5 minutes' where reference = $1`, [started.reference]);
    const summary = await reconcile(fake);
    expect(summary.changed).toBeGreaterThanOrEqual(1);
    expect((await statusOf(started.reference)).status).toBe('successful');
  });

  it('records a refusal as failed and passes the code on', async () => {
    fake.collectAnswer = new PaymentError('PAYMENT_REFUSED');
    await expect(startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake)).rejects.toMatchObject({ code: 'PAYMENT_REFUSED' });
    const { rows } = await admin!.query(`select status::text, failure_reason from public.payments where payer_user_id = $1 order by created_at desc limit 1`, [payer.userId]);
    expect(rows[0]).toMatchObject({ status: 'failed', failure_reason: 'PAYMENT_REFUSED' });
  });

  it('pays out to mobile money and applies the transfer notice', async () => {
    const out = await startPayout({ recipientUserId: other.userId, amountNgwee: 30000, phone: '0961234567', narration: 'QuickWork payment' }, fake);
    expect(out.status).toBe('pending');
    fake.states.set(out.reference, result('successful', 30000));
    await handleWebhook(notice('transfer.successful', out.reference, 'successful', 30000), 'valid', fake);
    expect((await statusOf(out.reference, 'payouts')).status).toBe('successful');
  });

  it('lets a member read only their own payments', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, Object.assign(new FakeProvider(), {}));
    const asPayer = paymentsRouter.createCaller({ user: payer, session: {} });
    const asOther = paymentsRouter.createCaller({ user: other, session: {} });
    const mine = await asPayer.status({ reference: started.reference });
    expect(mine).toMatchObject({ reference: started.reference });
    // Provider text and internal codes never reach the browser.
    expect(mine).not.toHaveProperty('failureReason');
    await expect(asOther.status({ reference: started.reference })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(paymentsRouter.createCaller({ user: null, session: {} }).status({ reference: started.reference })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('retries delivery that failed after a successful payment, and delivers once', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'subscription', amountNgwee: 9900, phone: '0971234567' }, fake);
    fake.states.set(started.reference, result('successful', 9900));
    failNext = true;
    const body = notice('collection.successful', started.reference, 'successful', 9900);
    await expect(handleWebhook(body, 'valid', fake)).rejects.toThrow('delivery down');
    const { rows } = await admin!.query(`select status::text, fulfilled_at from public.payments where reference = $1`, [started.reference]);
    expect(rows[0]).toMatchObject({ status: 'successful', fulfilled_at: null });
    // Lenco retries the notice: delivery runs again and is recorded.
    await expect(handleWebhook(body, 'valid', fake)).resolves.toMatchObject({ httpStatus: 200 });
    expect(delivered.filter((id) => id)).toHaveLength(1);
    // Reconciliation and further retries never deliver twice.
    await reconcile(fake);
    await handleWebhook(body, 'valid', fake);
    expect(delivered).toHaveLength(1);
  });

  it('never applies a notice Lenco cannot confirm, and asks for a retry', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake);
    const down = Object.assign(new FakeProvider(), { getCollection: async () => { throw new PaymentError('PAYMENT_PROVIDER_UNREACHABLE', true); } });
    await expect(handleWebhook(notice('collection.successful', started.reference, 'successful', 2500), 'valid', down)).resolves.toMatchObject({ httpStatus: 503, outcome: 'unconfirmed' });
    await expect(handleWebhook(notice('collection.failed', started.reference, 'failed', 2500), 'valid', down)).resolves.toMatchObject({ httpStatus: 503 });
    expect((await statusOf(started.reference)).status).toBe('awaiting_approval');
  });

  it('sends money that arrives after a recorded failure to review, never drops it', async () => {
    fake.collectAnswer = new PaymentError('PAYMENT_REFUSED');
    await expect(startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake)).rejects.toThrow();
    const { rows } = await admin!.query<{ reference: string }>(`select reference from public.payments where payer_user_id = $1 and status = 'failed' order by created_at desc limit 1`, [payer.userId]);
    const reference = rows[0]!.reference;
    fake.states.set(reference, result('successful', 2500));
    await handleWebhook(notice('collection.successful', reference, 'successful', 2500, 'late'), 'valid', fake);
    expect(await statusOf(reference)).toMatchObject({ status: 'needs_review', failure_reason: 'LATE_SUCCESS' });
  });

  it('holds a success with no currency, and a payout with no amount, for review', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake);
    fake.states.set(started.reference, { ...result('successful', 2500), currency: null });
    await handleWebhook(notice('collection.successful', started.reference, 'successful', 2500, 'nocurrency'), 'valid', fake);
    expect((await statusOf(started.reference)).status).toBe('needs_review');
    const out = await startPayout({ recipientUserId: other.userId, amountNgwee: 30000, phone: '0961234567', narration: 'QuickWork' }, fake);
    fake.states.set(out.reference, result('successful', null));
    await handleWebhook(notice('transfer.successful', out.reference, 'successful', 0, 'noamount'), 'valid', fake);
    expect((await statusOf(out.reference, 'payouts')).status).toBe('needs_review');
  });

  it('closes a payment the provider never received, after half an hour', async () => {
    fake.collectAnswer = new PaymentError('PAYMENT_PROVIDER_UNREACHABLE', true);
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake);
    fake.states.delete(started.reference);
    await admin!.query(`update public.payments set created_at = now() - interval '45 minutes', updated_at = now() - interval '5 minutes' where reference = $1`, [started.reference]);
    await reconcile(fake);
    expect(await statusOf(started.reference)).toMatchObject({ status: 'failed', failure_reason: 'PAYMENT_NOT_RECEIVED' });
  });

  it('records a re-serialised copy of a signed notice as the same event', async () => {
    const started = await startPayment({ payerUserId: payer.userId, purpose: 'cv_extra', amountNgwee: 2500, phone: '0971234567' }, fake);
    fake.states.set(started.reference, result('successful', 2500));
    const body = notice('collection.successful', started.reference, 'successful', 2500);
    await handleWebhook(body, 'valid', fake);
    await expect(handleWebhook(JSON.stringify(JSON.parse(body), null, 2), 'valid', fake)).resolves.toMatchObject({ outcome: 'duplicate' });
    const { rows } = await admin!.query(`select count(*)::int as n from public.payment_events where reference = $1`, [started.reference]);
    expect(rows[0].n).toBe(1);
  });

  it('delivers many payments at once without starving the connection pool', async () => {
    const references: string[] = [];
    for (let n = 0; n < 12; n += 1) {
      const started = await startPayment({ payerUserId: payer.userId, purpose: 'hire_credit', amountNgwee: 1000, phone: '0971234567' }, fake);
      fake.states.set(started.reference, result('successful', 1000));
      references.push(started.reference);
    }
    const startedAt = Date.now();
    await Promise.all(references.map((reference) => handleWebhook(notice('collection.successful', reference, 'successful', 1000), 'valid', fake)));
    expect(Date.now() - startedAt).toBeLessThan(5000);
    const { rows } = await admin!.query(`select count(*)::int as n from public.payments where reference = any($1) and fulfilled_at is not null`, [references]);
    expect(rows[0].n).toBe(12);
    expect(hireCredits).toBe(12);
  });

  it('records every distinct event, even one with no reference', async () => {
    const credit = (id: string) => JSON.stringify({ event: 'transaction.credit', data: { id, amount: 1 } });
    for (const id of ['t1', 't2', 't3']) await handleWebhook(credit(`${tag}-${id}`), 'valid', fake);
    const { rows } = await admin!.query(`select count(*)::int as n from public.payment_events where event_type = 'transaction.credit' and payload->'data'->>'id' like $1`, [`${tag}-%`]);
    expect(rows[0].n).toBe(3);
  });

  it('keeps the audit trail insert-only and away from anon and authenticated', async () => {
    await expect(app!.query(`update public.payment_events set outcome = 'x'`)).rejects.toThrow(/permission denied/);
    await expect(app!.query(`delete from public.payment_events`)).rejects.toThrow(/permission denied/);
    await expect(app!.query(`delete from public.payments`)).rejects.toThrow(/permission denied/);
    const { rows } = await admin!.query(`select count(*)::int as n from information_schema.role_table_grants where table_name in ('payments','payouts','payment_events') and grantee in ('anon','authenticated','PUBLIC')`);
    expect(rows[0].n).toBe(0);
  });
});
