import { describe, expect, it } from 'vitest';
import { agreedWork, pledgeFirst, pledgeRequiredFor, safeNext } from './pledgeGate';

describe('pledge gate', () => {
  it('asks for the pledge everywhere except the pledge, sign-in and company pages', () => {
    expect(pledgeRequiredFor('/dashboard')).toBe(true);
    expect(pledgeRequiredFor('/opportunities')).toBe(true);
    expect(pledgeRequiredFor('/welcome')).toBe(true);
    expect(pledgeRequiredFor('/pledge')).toBe(false);
    expect(pledgeRequiredFor('/auth')).toBe(false);
    expect(pledgeRequiredFor('/about')).toBe(false);
    expect(pledgeRequiredFor('/how-we-use-ai')).toBe(false);
    expect(pledgeRequiredFor('/pledgex')).toBe(true);
    expect(pledgeRequiredFor('/profile/create')).toBe(true);
    expect(pledgeFirst('/profile/create')).toBe(true);
    expect(pledgeFirst('/profile')).toBe(false);
    expect(pledgeFirst('/quickwork')).toBe(true);
    expect(pledgeFirst('/quickworker')).toBe(false);
    expect(pledgeFirst('/dashboard')).toBe(false);
  });

  it('never stands between a person and work they agreed to', () => {
    expect(agreedWork('/quickwork', '?tab=bookings')).toBe(true);
    for (const search of ['', '?tab=talent', '?tab=post', '?tab=bookingsx']) expect(agreedWork('/quickwork', search)).toBe(false);
    expect(agreedWork('/dashboard', '?tab=bookings')).toBe(false);
  });

  it('returns only to a page on this site', () => {
    expect(safeNext('/jobs/123?x=1#apply')).toBe('/jobs/123?x=1#apply');
    expect(safeNext(null)).toBe('/dashboard');
    expect(safeNext('https://evil.example')).toBe('/dashboard');
    expect(safeNext('//evil.example')).toBe('/dashboard');
    expect(safeNext('/\\evil.example')).toBe('/dashboard');
    expect(safeNext('/pledge?next=/x')).toBe('/dashboard');
    for (const sneaky of ['/\t/evil.example', '/\n/evil.example', '/\r\\evil.example', '/ /evil.example', '/%09/evil.example', '/\u0000/x']) {
      const next = safeNext(sneaky);
      expect(new URL(next, 'https://levavtalent.com/pledge').origin).toBe('https://levavtalent.com');
    }
    expect(safeNext('/\t/evil.example')).toBe('/dashboard');
    expect(safeNext('/./pledge')).toBe('/dashboard');
    for (const dots of ['/.//evil.example', '/..//evil.example', '/a/..//evil.example', '/%2e//evil.example', '/%2E%2E//evil.example', '/././/evil.example']) {
      expect(safeNext(dots)).toBe('/dashboard');
    }
    expect(safeNext('/jobs/./123')).toBe('/jobs/123');
  });
  it('never returns to sign-in', () => {
    expect(safeNext('/auth')).toBe('/dashboard');
    expect(safeNext('/auth?mode=signup')).toBe('/dashboard');
    expect(safeNext('/authors')).toBe('/authors');
    expect(safeNext('/quickwork?tab=mine#top')).toBe('/quickwork?tab=mine#top');
  });
});
