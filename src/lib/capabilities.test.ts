import { describe, expect, it } from 'vitest';
import { CAPABILITIES } from './capabilities';

describe('capability register', () => {
  const status = (id: string) => CAPABILITIES.find((c) => c.id === id)?.status;

  it('never marks unbuilt or unreviewed work as live', () => {
    for (const id of ['quickwork_reviews', 'level28', 'employer_saved_searches', 'employer_fit', 'wri']) {
      expect(status(id)).not.toBe('live');
    }
  });

  it('marks the verified-employer and verification features live', () => {
    expect(status('talent_search')).toBe('live');
    expect(status('company_verification')).toBe('live');
    expect(status('jobs')).toBe('live');
  });

  it('keeps ids unique', () => {
    const ids = CAPABILITIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
