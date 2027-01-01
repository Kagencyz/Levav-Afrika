import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enZM } from '@/copy/locales/en-ZM';
import { pledgeRequiredFor } from './pledgeGate';

const words = (page: string) => Object.entries(enZM).filter(([key]) => key.startsWith(`${page}.`)).map(([, value]) => value).join(' ');

describe('privacy and terms (PDR-0073)', () => {
  it('can be read before the pledge is signed', () => {
    expect(pledgeRequiredFor('/privacy')).toBe(false);
    expect(pledgeRequiredFor('/terms')).toBe(false);
  });
  it('claims no registration or approval that Levav does not have', () => {
    expect(words('privacy') + words('terms')).not.toMatch(/registered with|licensed by|compliant|certified/i);
  });
  it('says what the sign-in cookie really lasts, and the page can be zoomed', () => {
    expect(readFileSync('server/lib/jwt.ts', 'utf8')).toContain('60 * 60 * 24 * 7');
    expect(enZM['privacy.cookies.body']).toContain('7 days');
    expect(readFileSync('index.html', 'utf8')).not.toMatch(/user-scalable|maximum-scale/);
  });
});
