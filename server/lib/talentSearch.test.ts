import { describe, expect, it } from 'vitest';
import { criteriaUsed, savedTalentSearchFilters } from './talentSearch';

describe('saved employer search filters', () => {
  it('refuses a profile with no criterion, so it never matches every talent', () => {
    expect(savedTalentSearchFilters.safeParse({}).success).toBe(false);
    expect(savedTalentSearchFilters.safeParse({ q: '   ' }).success).toBe(false);
  });

  it('accepts a profile with one criterion and lists which criteria it uses', () => {
    const parsed = savedTalentSearchFilters.safeParse({ provinces: ['Lusaka'], availability: ['now'] });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(criteriaUsed(parsed.data)).toEqual(['province', 'availability']);
  });

  it('refuses unknown fields rather than storing them', () => {
    expect(savedTalentSearchFilters.safeParse({ q: 'nurse', phone: '0971234567' }).success).toBe(false);
  });

  it('refuses values outside the vocabulary', () => {
    expect(savedTalentSearchFilters.safeParse({ provinces: ['Atlantis'] }).success).toBe(false);
  });
});
