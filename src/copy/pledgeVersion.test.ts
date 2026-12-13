// PDR-0032 §3: signatures record which wording a member agreed to. If the
// pledge wording changes, PLEDGE_VERSION must change too; this test fails
// until both PLEDGE_VERSION and PLEDGE_WORDING_SHA256 are updated together.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PLEDGE_VERSION, PLEDGE_WORDING_SHA256 } from '../../server/lib/pledgeVersion';
import { locales } from './index';

function pledgeWordingDigest(): string {
  const strings = locales['en-ZM'] as Record<string, string>;
  // Every line of the pledge's wording, in a fixed order.
  const wording = /^pledge\.(kicker|title|tagline|belief\d+|lead|item\d+\.(title|body)|declaration\.(title|line\d+)|closing\.(name|line))$/;
  const keys = Object.keys(strings).filter((key) => wording.test(key)).sort();
  expect(keys).toHaveLength(54);
  return createHash('sha256').update(keys.map((key) => strings[key] ?? '').join('\n')).digest('hex');
}

describe('pledge version', () => {
  it('changes whenever the wording changes', () => {
    expect({ version: PLEDGE_VERSION, sha256: pledgeWordingDigest() }).toEqual({ version: PLEDGE_VERSION, sha256: PLEDGE_WORDING_SHA256 });
  });
});
