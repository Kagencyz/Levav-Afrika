import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { LencoProvider } from './lenco';
import { kwachaToNgwee, ngweeToKwacha, normaliseZambianMobile } from './money';
import { PaymentError } from './types';

const apiKey = 'test-key-123';
const sign = (body: string) => createHmac('sha512', createHash('sha256').update(apiKey).digest('hex')).update(body).digest('hex');

function fakeFetch(responses: Array<{ status: number; body: unknown }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const next = responses.shift() ?? { status: 500, body: {} };
    return new Response(JSON.stringify(next.body), { status: next.status });
  }) as unknown as typeof fetch;
  return { fetcher, calls };
}

const provider = (fetcher: typeof fetch, payoutAccountId: string | null = 'acc-1') =>
  new LencoProvider({ apiKey, baseUrl: 'https://lenco.test/access/v2', payoutAccountId, timeoutMs: 1000 }, fetcher);

describe('money', () => {
  it('keeps kwacha as whole ngwee', () => {
    expect(ngweeToKwacha(15050)).toBe(150.5);
    expect(kwachaToNgwee('150.50')).toBe(15050);
    expect(kwachaToNgwee(0.1 + 0.2)).toBe(30);
    expect(kwachaToNgwee('abc')).toBeNull();
    expect(() => ngweeToKwacha(0)).toThrow(PaymentError);
  });

  it('reads Zambian mobile numbers in any common form and knows the operator', () => {
    expect(normaliseZambianMobile('+260 97 123 4567')).toEqual({ phone: '0971234567', operator: 'airtel' });
    expect(normaliseZambianMobile('0961234567')).toEqual({ phone: '0961234567', operator: 'mtn' });
    expect(normaliseZambianMobile('260-955-123456')).toEqual({ phone: '0955123456', operator: 'zamtel' });
    for (const bad of ['0211234567', '12345', '+27 82 123 4567', '09612345678']) {
      expect(() => normaliseZambianMobile(bad)).toThrow('PAYMENT_PHONE_INVALID');
    }
  });
});

describe('LencoProvider', () => {
  it('asks for a mobile-money collection in kwacha with the documented fields and a bearer token', async () => {
    const { fetcher, calls } = fakeFetch([{ status: 200, body: { status: true, data: { id: 'c1', amount: '150.50', currency: 'ZMW', reference: 'lv_pay_x', lencoReference: 'L1', status: 'pay-offline', fee: null } } }]);
    const result = await provider(fetcher).collectMobileMoney({ reference: 'lv_pay_x', amountNgwee: 15050, phone: '0971234567', operator: 'airtel' });
    expect(calls[0]!.url).toBe('https://lenco.test/access/v2/collections/mobile-money');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer test-key-123');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ amount: 150.5, reference: 'lv_pay_x', phone: '0971234567', operator: 'airtel', country: 'zm', bearer: 'merchant' });
    expect(result).toMatchObject({ status: 'awaiting_approval', amountNgwee: 15050, providerReference: 'L1' });
  });

  it('maps provider failures to stable codes, marking only server and network errors as retryable', async () => {
    await expect(provider(fakeFetch([{ status: 503, body: {} }]).fetcher).getCollection('r')).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_ERROR', retryable: true });
    await expect(provider(fakeFetch([{ status: 401, body: {} }]).fetcher).getCollection('r')).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_AUTH', retryable: false });
    await expect(provider(fakeFetch([{ status: 400, body: { status: false } }]).fetcher).collectMobileMoney({ reference: 'r', amountNgwee: 100, phone: '0971234567', operator: 'airtel' })).rejects.toMatchObject({ code: 'PAYMENT_REFUSED' });
    expect(await provider(fakeFetch([{ status: 404, body: {} }]).fetcher).getCollection('r')).toBeNull();
    // A 2xx Levav cannot read may have gone through: retryable, never a refusal.
    await expect(provider(fakeFetch([{ status: 200, body: { status: true } }]).fetcher).collectMobileMoney({ reference: 'r', amountNgwee: 100, phone: '0971234567', operator: 'airtel' })).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_UNEXPECTED', retryable: true });
    const offline = (async () => { throw new TypeError('network'); }) as unknown as typeof fetch;
    await expect(provider(offline).getCollection('r')).rejects.toMatchObject({ code: 'PAYMENT_PROVIDER_UNREACHABLE', retryable: true });
  });

  it('pays out only when a payout account is configured', async () => {
    await expect(provider(fakeFetch([]).fetcher, null).payoutMobileMoney({ reference: 'r', amountNgwee: 100, phone: '0971234567', operator: 'airtel', narration: 'x' })).rejects.toMatchObject({ code: 'PAYOUTS_NOT_CONFIGURED' });
    const { fetcher, calls } = fakeFetch([{ status: 200, body: { status: true, data: { id: 't1', amount: '1.00', status: 'pending', reference: 'r', lencoReference: 'T1', fee: '0.10' } } }]);
    const result = await provider(fetcher).payoutMobileMoney({ reference: 'r', amountNgwee: 100, phone: '0961234567', operator: 'mtn', narration: 'QuickWork' });
    expect(JSON.parse(calls[0]!.init.body as string)).toMatchObject({ accountId: 'acc-1', amount: 1, phone: '0961234567', operator: 'mtn', country: 'zm' });
    expect(result).toMatchObject({ status: 'pending', feeNgwee: 10 });
  });

  it('accepts only webhooks signed with the key derived from the API token', () => {
    const body = JSON.stringify({ event: 'collection.successful', data: { reference: 'lv_pay_x', status: 'successful', amount: '1.00' } });
    const lenco = provider(fakeFetch([]).fetcher);
    expect(lenco.verifyWebhook(body, sign(body))).toBe(true);
    expect(lenco.verifyWebhook(body, sign(body).toUpperCase())).toBe(true);
    expect(lenco.verifyWebhook(body, undefined)).toBe(false);
    expect(lenco.verifyWebhook(body, 'abc')).toBe(false);
    expect(lenco.verifyWebhook(body.replace('1.00', '9.00'), sign(body))).toBe(false);
    // The same payload re-serialised (Lenco's Node example) is accepted.
    const spaced = JSON.stringify(JSON.parse(body), null, 2);
    expect(lenco.verifyWebhook(spaced, sign(body))).toBe(true);
    const other = createHmac('sha512', 'wrong').update(body).digest('hex');
    expect(lenco.verifyWebhook(body, other)).toBe(false);
  });

  it('reads webhook events into a provider result', () => {
    const event = provider(fakeFetch([]).fetcher).parseWebhook(JSON.stringify({ event: 'transfer.failed', data: { reference: 'lv_out_y', status: 'failed', amount: '5', reasonForFailure: 'Wallet limit' } }));
    expect(event).toMatchObject({ type: 'transfer.failed', kind: 'transfer', reference: 'lv_out_y', result: { status: 'failed', amountNgwee: 500, failureReason: 'Wallet limit' } });
  });
});
