import { describe, expect, it } from 'vitest';
import { employerInitials, employerKey, employerLogoUrl } from './employerLogos';

describe('employer logos', () => {
  it('treats different spellings of one employer as one', () => {
    expect(new Set(['Yalelo Limited', 'YALELO LTD.', 'yalelo'].map(employerKey)).size).toBe(1);
  });
  it('gives a logo only to employers whose website was checked', () => {
    expect(employerLogoUrl('KoBold Metals Zambia')).toContain('/koboldmetals.com/');
    expect(employerLogoUrl('Industrial Development Corporation (IDC)')).toContain('/idc.co.zm/');
    expect(employerLogoUrl('KoBold Kitchen')).toBeNull();
  });
  it('makes initials that skip joining words', () => {
    expect(employerInitials('University of Kabwe')).toBe('UK');
    expect(employerInitials('GIZ')).toBe('G');
    expect(employerInitials('Donoli’s Kitchen')).toBe('DK');
  });
});
