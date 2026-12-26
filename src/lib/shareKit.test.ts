import { describe, expect, it } from 'vitest';
import { shareable, shareText, type ShareJob } from './shareKit';

const now = Date.parse('2026-12-28T08:00:00Z');
const job = (n: number, closesAt: string | null): ShareJob => ({ id: `id-${n}`, title: `Job ${n}`, employerName: 'KoBold', province: 'Copperbelt', city: null, workMode: 'on_site', closesAt });

describe('share kit', () => {
  it('leaves out jobs about to close and keeps the list short', () => {
    expect(shareable([job(1, '2026-12-28T20:00:00Z'), job(2, '2027-01-05T00:00:00Z'), job(3, null)], now).map((j) => j.id)).toEqual(['id-2', 'id-3']);
    expect(shareable(Array.from({ length: 30 }, (_, n) => job(n, null)), now)).toHaveLength(10);
  });
  it('gives every job its own link and one link to the rest', () => {
    const text = shareText([job(2, null)], 'internships', 'https://levavtalent.com', '/opportunities?type=internship');
    expect(text).toContain('1. Job 2\nKoBold · Copperbelt\nhttps://levavtalent.com/jobs/id-2');
    expect(text).toContain('https://levavtalent.com/opportunities?type=internship');
  });
});
