import { describe, expect, it } from 'vitest';
import { skillFit } from './applicantFit';

describe('applicant role fit', () => {
  it('matches skills regardless of case, spacing and punctuation', () => {
    const fit = skillFit(['Excel', 'Bank Reconciliation'], ['  excel ', 'bank   reconciliation.']);
    expect(fit).toEqual({ required: ['Excel', 'Bank Reconciliation'], matched: ['Excel', 'Bank Reconciliation'], missing: [] });
  });

  it('lists what the profile does not show, using the job\'s own wording', () => {
    const fit = skillFit(['Excel', 'Stock control', 'SAP'], ['Excel']);
    expect(fit?.matched).toEqual(['Excel']);
    expect(fit?.missing).toEqual(['Stock control', 'SAP']);
  });

  it('counts a repeated required skill once', () => {
    const fit = skillFit(['Excel', 'excel', ' EXCEL '], []);
    expect(fit?.required).toEqual(['Excel']);
  });

  it('returns null when there is no profile to compare, rather than scoring zero', () => {
    expect(skillFit(['Excel'], null)).toBeNull();
    expect(skillFit(['Excel'], undefined)).toBeNull();
  });

  it('returns null when the job lists no skills', () => {
    expect(skillFit([], ['Excel'])).toBeNull();
    expect(skillFit(['  '], ['Excel'])).toBeNull();
  });
});
