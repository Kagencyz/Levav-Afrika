// Which website an employer's logo belongs to. Only employers whose website was checked are listed:
// a wrong logo on a job is worse than none, and everyone else gets their initials (PDR-0045).
const DOMAINS: Record<string, string> = {
  'kobold metals': 'koboldmetals.com',
  'kobold metals zambia': 'koboldmetals.com',
  'frankfurt zoological society': 'fzs.org',
  giz: 'giz.de',
  yalelo: 'yalelo.com',
  'orbis zambia international': 'orbis.org',
  'cowater uk zambia': 'cowater.com',
  'asa microfinance zambia': 'asa-international.com',
  'talent house': 'talenthousepeople.com',
  'm j consultants': 'mjgroup.africa',
  'lusaka international community school': 'lics.sch.zm',
  'one acre fund': 'oneacrefund.org',
  'one acre fund zambia': 'oneacrefund.org',
  'access bank': 'accessbankplc.com',
  'access bank zambia': 'accessbankplc.com',
  ide: 'ideglobal.org',
  'radisson hotel group': 'radissonhotels.com',
  'unicef zambia': 'unicef.org',
  zesco: 'zesco.co.zm',
  // Checked on 27 Dec 2026: the website is the one in the employer's own application address, or their official page.
  'industrial development corporation idc': 'idc.co.zm',
  'securities and exchange commission': 'seczambia.org.zm',
  'ultimate ingenuity zambia': 'ultimateingenuity.com',
  'sunda international': 'sunda.com',
  'dimension data': 'dimensiondata.com',
  'hitachi construction machinery zambia': 'hitachicm.com',
  'home neat enterprises': 'homeneatzambia.com',
  'karibu trading': 'kaributrading.com',
  'levant biotech': 'levantbiotech.com',
  'expresscredit zambia': 'expresscredit.co.zm',
  'thorntree river lodge': 'africanbushcamps.com',
};

/** Brandfetch has only the full logo for these, not a square icon. */
const FULL_LOGO = new Set(['sunda.com']);

/** "Yalelo Limited" and "YALELO LTD." are one employer. */
export const employerKey = (name: string): string =>
  name.normalize('NFKC').toLowerCase().replace(/[’']/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+(limited|ltd|plc)$/u, '');

/** Brandfetch's logo service, made for showing in a page. It answers 404 when it has no logo. */
export function employerLogoUrl(name: string): string | null {
  const domain = DOMAINS[employerKey(name)];
  return domain ? `https://cdn.brandfetch.io/${domain}/w/128/h/128/theme/dark/fallback/404${FULL_LOGO.has(domain) ? '/type/logo' : ''}?c=1id6HX7SU4dZbr8S6Gg` : null;
}

/** Up to two initials, skipping joining words. */
export function employerInitials(name: string): string {
  const words = employerKey(name).split(' ').filter((word) => !['and', 'of', 'the'].includes(word));
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase();
}
