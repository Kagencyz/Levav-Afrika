// PDR-0034: Lenco (BroadPay Zambia Limited, Bank of Zambia licensed) behind the
// payment adapter. Endpoints from Lenco's v2 API reference:
//   POST /collections/mobile-money        GET /collections/status/:reference
//   POST /transfers/mobile-money          GET /transfers/status/:reference
// Webhooks carry X-Lenco-Signature: HMAC-SHA512 of the body, keyed with the
// hex SHA-256 of the API token.
// Assumption to confirm with the sandbox key: the token is sent as
// "Authorization: Bearer <token>" (Lenco's reference does not spell it out).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { kwachaToNgwee, ngweeToKwacha } from './money.js';
import { PaymentError, type PaymentProvider, type ProviderResult, type WebhookEvent } from './types.js';

export interface LencoConfig {
  apiKey: string;
  baseUrl: string;
  /** The Lenco account (or sub-account) payouts are debited from. Payouts are off without it. */
  payoutAccountId: string | null;
  timeoutMs: number;
}

type LencoStatus = 'pending' | 'successful' | 'failed' | 'pay-offline' | 'otp-required';

interface LencoRecord {
  id?: string;
  amount?: string | number;
  fee?: string | number | null;
  currency?: string;
  reference?: string | null;
  lencoReference?: string;
  status?: LencoStatus;
  reasonForFailure?: string | null;
}

function toResult(record: LencoRecord): ProviderResult {
  const status: ProviderResult['status'] =
    record.status === 'successful' ? 'successful'
      : record.status === 'failed' ? 'failed'
        : record.status === 'pay-offline' || record.status === 'otp-required' ? 'awaiting_approval'
          : 'pending';
  return {
    status,
    providerId: record.id ?? null,
    providerReference: record.lencoReference ?? null,
    amountNgwee: kwachaToNgwee(record.amount),
    currency: record.currency ?? null,
    feeNgwee: record.fee === null || record.fee === undefined ? null : kwachaToNgwee(record.fee),
    failureReason: record.reasonForFailure ? String(record.reasonForFailure).slice(0, 200) : null,
  };
}

export class LencoProvider implements PaymentProvider {
  readonly name = 'lenco';
  private readonly webhookKey: string;

  constructor(private readonly config: LencoConfig, private readonly fetcher: typeof fetch = fetch) {
    this.webhookKey = createHash('sha256').update(config.apiKey).digest('hex');
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<{ status: number; json: { status?: boolean; message?: string; data?: LencoRecord } | null }> {
    let response: Response;
    try {
      response = await this.fetcher(`${this.config.baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${this.config.apiKey}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.config.timeoutMs),
      });
    } catch {
      // A timeout or network error: the request may or may not have reached Lenco.
      throw new PaymentError('PAYMENT_PROVIDER_UNREACHABLE', true);
    }
    const text = await response.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { status: response.status, json };
  }

  private outcome(path: string, result: { status: number; json: { status?: boolean; data?: LencoRecord } | null }): ProviderResult {
    if (result.status >= 500) throw new PaymentError('PAYMENT_PROVIDER_ERROR', true);
    if (result.status === 401 || result.status === 403) throw new PaymentError('PAYMENT_PROVIDER_AUTH');
    if (result.status >= 400) throw new PaymentError(path.includes('transfer') ? 'PAYOUT_REFUSED' : 'PAYMENT_REFUSED');
    // A 2xx Levav cannot read may still have gone through: never treat it as a refusal.
    if (!result.json?.data) throw new PaymentError('PAYMENT_PROVIDER_UNEXPECTED', true);
    return toResult(result.json.data);
  }

  async collectMobileMoney(input: { reference: string; amountNgwee: number; phone: string; operator: 'mtn' | 'airtel' | 'zamtel' }) {
    const path = '/collections/mobile-money';
    return this.outcome(path, await this.call('POST', path, {
      amount: ngweeToKwacha(input.amountNgwee),
      reference: input.reference,
      phone: input.phone,
      operator: input.operator,
      country: 'zm',
      bearer: 'merchant',
    }));
  }

  async getCollection(reference: string) {
    const path = `/collections/status/${encodeURIComponent(reference)}`;
    const result = await this.call('GET', path);
    if (result.status === 404) return null;
    return this.outcome(path, result);
  }

  async payoutMobileMoney(input: { reference: string; amountNgwee: number; phone: string; operator: 'mtn' | 'airtel' | 'zamtel'; narration: string }) {
    if (!this.config.payoutAccountId) throw new PaymentError('PAYOUTS_NOT_CONFIGURED');
    const path = '/transfers/mobile-money';
    return this.outcome(path, await this.call('POST', path, {
      accountId: this.config.payoutAccountId,
      amount: ngweeToKwacha(input.amountNgwee),
      reference: input.reference,
      narration: input.narration.slice(0, 100),
      phone: input.phone,
      operator: input.operator,
      country: 'zm',
    }));
  }

  async getPayout(reference: string) {
    const path = `/transfers/status/${encodeURIComponent(reference)}`;
    const result = await this.call('GET', path);
    if (result.status === 404) return null;
    return this.outcome(path, result);
  }

  verifyWebhook(rawBody: string, signature: string | undefined): boolean {
    if (!signature || !/^[0-9a-f]{128}$/i.test(signature.trim())) return false;
    const given = Buffer.from(signature.trim().toLowerCase(), 'hex');
    const matches = (body: string) => {
      const expected = createHmac('sha512', this.webhookKey).update(body).digest();
      return expected.length === given.length && timingSafeEqual(expected, given);
    };
    if (matches(rawBody)) return true;
    // Lenco's Node example signs JSON.stringify(body); accept that form of the same payload too.
    try {
      return matches(JSON.stringify(JSON.parse(rawBody)));
    } catch {
      return false;
    }
  }

  parseWebhook(rawBody: string): WebhookEvent {
    const payload = JSON.parse(rawBody) as { event?: unknown; data?: LencoRecord };
    const type = typeof payload.event === 'string' ? payload.event.slice(0, 60) : 'unknown';
    const kind = type.startsWith('collection.') ? 'collection' : type.startsWith('transfer.') ? 'transfer' : 'other';
    const data = payload.data && typeof payload.data === 'object' ? payload.data : null;
    return {
      type,
      kind,
      reference: data && typeof data.reference === 'string' ? data.reference.slice(0, 64) : null,
      result: data && kind !== 'other' ? toResult(data) : null,
      payload,
    };
  }
}
