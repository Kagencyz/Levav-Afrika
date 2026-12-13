// PDR-0034: which provider is live. Payments are switched off (not faked) until
// the owner adds LENCO_API_KEY in Vercel; payouts also need LENCO_PAYOUT_ACCOUNT_ID.
import { LencoProvider } from './lenco.js';
import type { PaymentProvider } from './types.js';

export interface PaymentsConfig {
  enabled: boolean;
  payoutsEnabled: boolean;
}

export function paymentsConfig(env: Record<string, string | undefined> = process.env): PaymentsConfig {
  const key = env.LENCO_API_KEY?.trim();
  return { enabled: Boolean(key), payoutsEnabled: Boolean(key && env.LENCO_PAYOUT_ACCOUNT_ID?.trim()) };
}

let cached: { key: string; provider: PaymentProvider } | null = null;

/** The configured provider, or null when payments are off. */
export function paymentProvider(env: Record<string, string | undefined> = process.env): PaymentProvider | null {
  const apiKey = env.LENCO_API_KEY?.trim();
  if (!apiKey) return null;
  const cacheKey = `${apiKey}|${env.LENCO_BASE_URL ?? ''}|${env.LENCO_PAYOUT_ACCOUNT_ID ?? ''}`;
  if (cached?.key === cacheKey) return cached.provider;
  const provider = new LencoProvider({
    apiKey,
    baseUrl: (env.LENCO_BASE_URL?.trim() || 'https://api.lenco.co/access/v2').replace(/\/+$/, ''),
    payoutAccountId: env.LENCO_PAYOUT_ACCOUNT_ID?.trim() || null,
    timeoutMs: 20_000,
  });
  cached = { key: cacheKey, provider };
  return provider;
}
