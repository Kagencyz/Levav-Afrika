import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { featuredPlans, freePilot, hireCreditPrice, payeeConfig } from './jobsConfig.js';
import { AGREEMENT_VERSION, DEPOSIT_PERCENT, depositFor, isSignature } from './quickworkAgreement.js';

describe('QuickWork agreement', () => {
  it('works out a down payment in whole kwacha that never passes the price', () => {
    expect(depositFor(40_000)).toBe(12_000);
    expect(depositFor(33_300)).toBe(10_000); // K99.90 becomes K100
    expect(depositFor(100)).toBe(100);
    expect(depositFor(50)).toBe(50);
  });

  // People sign these words. If this fails, raise AGREEMENT_VERSION and then update the fingerprint.
  it('ties the signed words to the version', () => {
    const terms = readFileSync('docs/product/COPY_DICTIONARY.md', 'utf8').split('\n').filter((line) => line.startsWith('| `agreement.term.'));
    expect(terms).toHaveLength(5);
    expect(DEPOSIT_PERCENT).toBe(30); // Part of the signed words, so it moves with the version too.
    expect(`${AGREEMENT_VERSION}:${createHash('sha256').update(terms.join('\n')).digest('hex').slice(0, 12)}`).toBe('quickwork.agreement.v1:871bf2353765');
  });
});

describe('signature', () => {
  it('needs two letters that can be seen, in any script', () => {
    expect(['Mwila Banda', 'Ng', '李明'].every(isSignature)).toBe(true);
    expect(['', '  ', '..', '12', '\u200b\u200b', '\u3164\u3164', '\u115f\u115f', 'A'].some(isSignature)).toBe(false);
  });
});

describe('free pilot', () => {
  const paid = { JOBS_MOMO_ACCOUNT_NAME: 'Levav', JOBS_MOMO_MTN_NUMBER: '0961111111', JOBS_HIRE_CREDIT_PRICE_ZMW: '100' };
  it('sells nothing unless someone ends it on purpose', () => {
    expect(freePilot({})).toBe(true);
    expect(featuredPlans(paid)).toEqual([]);
    expect(payeeConfig(paid).enabled).toBe(false);
    expect(hireCreditPrice(paid)).toBeNull();
    expect(featuredPlans({ ...paid, LEVAV_FREE_PILOT: 'off' })).toHaveLength(2);
  });
});
