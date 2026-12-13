// PDR-0032 §3: signatures record which wording a member agreed to. If the
// pledge wording changes, PLEDGE_VERSION must change too; this test fails
// until both PLEDGE_VERSION and PLEDGE_WORDING_SHA256 are updated together.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { PLEDGE_VERSION, PLEDGE_WORDING_SHA256 } from '../../server/lib/pledgeVersion';
import { locales } from './index';

function pledgeWordingDigest(): string {
  const strings = locales['en-ZM'] as Record<string, string>;
  const keys = ['pledge.title', 'pledge.kicker', 'pledge.intro', ...[1, 2, 3, 4, 5, 6].flatMap((n) => [`pledge.item${n}.title`, `pledge.item${n}.body`])];
  return createHash('sha256').update(keys.map((key) => strings[key] ?? '').join('\n')).digest('hex');
}

describe('pledge version', () => {
  it('changes whenever the wording changes', () => {
    expect({ version: PLEDGE_VERSION, sha256: pledgeWordingDigest() }).toEqual({ version: PLEDGE_VERSION, sha256: PLEDGE_WORDING_SHA256 });
  });
});
