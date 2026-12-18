import { describe, expect, it } from 'vitest';
import { hasAtMostTwoDecimals } from './kwacha';

describe('QuickWork kwacha rule', () => {
  it('accepts every two-decimal amount up to K1,000,000', () => {
    // 100,000,000 values: checked in full, as the reviewer did, so no range is missed.
    for (let ngwee = 1; ngwee <= 100_000_000; ngwee += 1) {
      if (!hasAtMostTwoDecimals(Number((ngwee / 100).toFixed(2)))) throw new Error(`refused ${ngwee / 100}`);
    }
  }, 120_000);

  it('refuses a third decimal', () => {
    for (const value of [10.005, 0.001, 131072.025, 999999.999]) expect(hasAtMostTwoDecimals(value)).toBe(false);
  });
});
