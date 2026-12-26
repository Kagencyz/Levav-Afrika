import { describe, expect, it } from 'vitest';
import { emailLink, idsFromParam, openToMember, stillToApply } from './applyQueue';

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;

describe('apply queue', () => {
  it('keeps match order and leaves out jobs already applied for', () => {
    const matches = [1, 2, 3].map((n) => ({ job: { id: id(n) } }));
    expect(stillToApply(matches, [{ jobId: id(1), stage: 'applied' }, { jobId: id(2), stage: 'saved' }]).map((m) => m.job.id)).toEqual([id(2), id(3)]);
  });
  it('holds back only Levav applications until the profile is vetted', () => {
    const matches = ['levav', 'email', 'external_url'].map((applyMethod) => ({ job: { applyMethod } }));
    expect(openToMember(matches, false).map((m) => m.job.applyMethod)).toEqual(['email', 'external_url']);
    expect(openToMember(matches, true)).toHaveLength(3);
  });
  it('reads only real job ids from the address, once each and never more than a session', () => {
    expect(idsFromParam(`${id(1)},x,<script>,${id(1)},${id(2)}`)).toEqual([id(1), id(2)]);
    expect(idsFromParam(Array.from({ length: 30 }, () => crypto.randomUUID()).join(','))).toHaveLength(10);
    expect(idsFromParam(null)).toEqual([]);
  });
  it('writes an email that cannot gain extra recipients', () => {
    const link = emailLink('hr@x.co.zm?cc=bad@x.com', 'Clerk & driver', 'Dear team,\nHello');
    expect(link).toBe('mailto:hr@x.co.zm%3Fcc%3Dbad@x.com?subject=Clerk%20%26%20driver&body=Dear%20team%2C%0D%0AHello');
  });
});
