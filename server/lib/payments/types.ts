// PDR-0008: QuickWork and every paid feature talk to this interface, never to a
// provider directly. Adding or swapping a provider never changes the callers.

export type MobileOperator = 'mtn' | 'airtel' | 'zamtel';

/** A provider's view of a collection (money in) or transfer (money out). */
export interface ProviderResult {
  status: 'pending' | 'awaiting_approval' | 'successful' | 'failed';
  providerId: string | null;
  providerReference: string | null;
  /** Whole ngwee, as the provider reports it. */
  amountNgwee: number | null;
  currency: string | null;
  feeNgwee: number | null;
  failureReason: string | null;
}

export interface WebhookEvent {
  type: string;
  kind: 'collection' | 'transfer' | 'other';
  reference: string | null;
  result: ProviderResult | null;
  payload: unknown;
}

export interface PaymentProvider {
  readonly name: string;
  /** Asks the customer's phone to approve a payment. */
  collectMobileMoney(input: { reference: string; amountNgwee: number; phone: string; operator: MobileOperator }): Promise<ProviderResult>;
  getCollection(reference: string): Promise<ProviderResult | null>;
  /** Sends money to a mobile-money number. Needs a payout account to be configured. */
  payoutMobileMoney(input: { reference: string; amountNgwee: number; phone: string; operator: MobileOperator; narration: string }): Promise<ProviderResult>;
  getPayout(reference: string): Promise<ProviderResult | null>;
  /** True only for a payload the provider signed. */
  verifyWebhook(rawBody: string, signature: string | undefined): boolean;
  parseWebhook(rawBody: string): WebhookEvent;
}

/** Stable codes the routes map to approved copy. */
export class PaymentError extends Error {
  constructor(public readonly code: string, public readonly retryable = false) {
    super(code);
    this.name = 'PaymentError';
  }
}
