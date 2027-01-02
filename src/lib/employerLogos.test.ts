import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { employerInitials, employerKey, employerLogoUrl, logoFillsTile } from './employerLogos';

describe('employer logos', () => {
  it('treats different spellings of one employer as one', () => {
    expect(new Set(['Yalelo Limited', 'YALELO LTD.', 'yalelo'].map(employerKey)).size).toBe(1);
  });
  it('gives a logo only to employers whose website was checked', () => {
    expect(employerLogoUrl('KoBold Metals Zambia')).toContain('/koboldmetals.com/');
    expect(employerLogoUrl('Industrial Development Corporation (IDC)')).toContain('/idc.co.zm/');
    expect(employerLogoUrl('First Quantum Minerals (FQM)')).toContain('/first-quantum.com/');
    expect(employerLogoUrl('ZCCM Investments Holdings Plc')).toContain('/zccm-ih.com.zm/');
    expect(employerLogoUrl('National Milling Corporation Limited')).toContain('/nmc.co.zm/');
    expect(employerLogoUrl('KoBold Kitchen')).toBeNull();
  });
  it('uses the file we keep when the logo service has none', () => {
    for (const [name, file] of [
      ['Bank of Zambia', 'bank-of-zambia'],
      ['BFConsult', 'bfconsult'],
      ['First Alliance Bank', 'first-alliance-bank'],
      ['National Pension Scheme Authority (NAPSA)', 'napsa'],
      ['Entrepreneurs Financial Centre (EFC)', 'efc'],
      ['Avencion', 'avencion'],
      ['Autoguard Engineering Limited', 'autoguard'],
      ['Centre for Infectious Disease Research in Zambia (CIDRZ)', 'cidrz'],
      ['Heartland’s Best Zambia', 'heartlands-best'],
      ['Zamharvest (Zam Harvest One Limited)', 'heartlands-best'],
    ] as const) {
      expect(employerLogoUrl(name)).toBe(`/employers/${file}.png`);
      expect(existsSync(`public/employers/${file}.png`)).toBe(true);
    }
  });
  it('makes initials that skip joining words', () => {
    expect(employerInitials('University of Kabwe')).toBe('UK');
    expect(employerInitials('GIZ')).toBe('G');
    expect(employerInitials('Donoli’s Kitchen')).toBe('DK');
  });
  it('lets only a logo with its own background fill the tile', () => {
    expect(logoFillsTile(employerLogoUrl('Avencion'))).toBe(true);
    expect(logoFillsTile(employerLogoUrl('Bank of Zambia'))).toBe(false);
    expect(logoFillsTile(null)).toBe(false);
  });
});
