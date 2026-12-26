// Featured placement pricing and the mobile-money payee (PDR-0018 §3).
// All of it is server configuration so prices can change without a deploy of
// client code, and so no payee number is ever hard-coded.

export interface FeaturedPlan {
  code: 'featured_7' | 'featured_30';
  days: number;
  /** Whole ZMW. */
  amount: number;
}

function positiveInt(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * PDR-0041: during the pilot Levav charges nobody. Nothing is on sale and hires are unlimited.
 * On unless LEVAV_FREE_PILOT is "off", so ending the pilot is a deliberate step.
 */
export const freePilot = (env: NodeJS.ProcessEnv = process.env): boolean => env.LEVAV_FREE_PILOT !== 'off';

export function featuredPlans(env: NodeJS.ProcessEnv = process.env): FeaturedPlan[] {
  if (freePilot(env)) return [];
  return [
    { code: 'featured_7', days: 7, amount: positiveInt(env.JOBS_FEATURED_7_PRICE_ZMW, 150) },
    { code: 'featured_30', days: 30, amount: positiveInt(env.JOBS_FEATURED_30_PRICE_ZMW, 450) },
  ];
}

export interface PayeeConfig {
  enabled: boolean;
  accountName: string | null;
  mtnNumber: string | null;
  airtelNumber: string | null;
}

export function payeeConfig(env: NodeJS.ProcessEnv = process.env): PayeeConfig {
  const accountName = env.JOBS_MOMO_ACCOUNT_NAME?.trim() || null;
  const mtnNumber = env.JOBS_MOMO_MTN_NUMBER?.trim() || null;
  const airtelNumber = env.JOBS_MOMO_AIRTEL_NUMBER?.trim() || null;
  return {
    // Payments stay off until a real payee is configured — never a placeholder number.
    enabled: !freePilot(env) && Boolean(accountName && (mtnNumber || airtelNumber)),
    accountName,
    mtnNumber,
    airtelNumber,
  };
}

/**
 * Price of one hire credit (whole ZMW), needed from an organisation's third
 * hire onwards (PDR-0021 §3). Unset means hire credits are not on sale yet and
 * employers past their free hires are asked to contact Levav. No default price.
 */
export function hireCreditPrice(env: NodeJS.ProcessEnv = process.env): number | null {
  if (freePilot(env)) return null;
  const value = Number(env.JOBS_HIRE_CREDIT_PRICE_ZMW);
  return Number.isInteger(value) && value > 0 ? value : null;
}
