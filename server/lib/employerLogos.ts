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
  // From the owner's list of employers; each logo seen beside its address on 27 Dec 2026.
  'barrick mining corporation': 'barrick.com',
  'barrick gold corporation': 'barrick.com',
  barrick: 'barrick.com',
  'first quantum minerals': 'first-quantum.com',
  'first quantum minerals fqm': 'first-quantum.com',
  'zccm investments holdings': 'zccm-ih.com.zm',
  'zccm ih': 'zccm-ih.com.zm',
  'plan international zambia': 'plan-international.org',
  'plan international': 'plan-international.org',
  'national milling corporation': 'nmc.co.zm',
  'first national bank zambia': 'fnbzambia.co.zm',
  'fnb zambia': 'fnbzambia.co.zm',
};

/** Logos we keep ourselves, sent by the owner, for employers the logo service does not have. */
const OWN_FILES: Record<string, string> = {
  'bank of zambia': '/employers/bank-of-zambia.png',
  'bank of zambia boz': '/employers/bank-of-zambia.png',
  autoguard: '/employers/autoguard.png',
  'autoguard engineering': '/employers/autoguard.png',
  // Pale lettering, so the file carries its own blue background (owner, 28 Dec 2026).
  avencion: '/employers/avencion.png',
  bfconsult: '/employers/bfconsult.png',
  'bf consult': '/employers/bfconsult.png',
  'first alliance bank': '/employers/first-alliance-bank.png',
  'first alliance bank zambia': '/employers/first-alliance-bank.png',
  'first alliance bank z': '/employers/first-alliance-bank.png',
  // From the adverts the owner sent on 2 Jan 2027.
  napsa: '/employers/napsa.png',
  'national pension scheme authority': '/employers/napsa.png',
  'national pension scheme authority napsa': '/employers/napsa.png',
  'entrepreneurs financial centre': '/employers/efc.png',
  'entrepreneurs financial centre efc': '/employers/efc.png',
  'efc zambia': '/employers/efc.png',
  cidrz: '/employers/cidrz.png',
  'centre for infectious disease research in zambia': '/employers/cidrz.png',
  'centre for infectious disease research in zambia cidrz': '/employers/cidrz.png',
  // Zamharvest trades as Heartland's Best; its adverts use hr@zamharvest.com.
  zamharvest: '/employers/heartlands-best.png',
  'zam harvest one': '/employers/heartlands-best.png',
  'zamharvest zam harvest one': '/employers/heartlands-best.png',
  'heartlands best': '/employers/heartlands-best.png',
  'heartlands best zambia': '/employers/heartlands-best.png',
};

/** Files with their own background colour, which fills the whole tile (owner, 28 Dec 2026). */
const FILLS_TILE = new Set(['/employers/avencion.png', '/employers/efc.png']);
export const logoFillsTile = (url: string | null): boolean => url !== null && FILLS_TILE.has(url);

/** Brandfetch has only the full logo for these, not a square icon. */
const FULL_LOGO = new Set(['sunda.com']);

/** "Yalelo Limited" and "YALELO LTD." are one employer. */
export const employerKey = (name: string): string =>
  name.normalize('NFKC').toLowerCase().replace(/[’']/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+(limited|ltd|plc)$/u, '');

/** The logo file we keep ourselves, if any. Emails use only these: the logo service is for web pages. */
export const ownLogoFile = (name: string): string | null => OWN_FILES[employerKey(name)] ?? null;

/** Brandfetch's logo service, made for showing in a page. It answers 404 when it has no logo. */
export function employerLogoUrl(name: string): string | null {
  const key = employerKey(name);
  if (OWN_FILES[key]) return OWN_FILES[key];
  const domain = DOMAINS[key];
  return domain ? `https://cdn.brandfetch.io/${domain}/w/128/h/128/theme/dark/fallback/404${FULL_LOGO.has(domain) ? '/type/logo' : ''}?c=1id6HX7SU4dZbr8S6Gg` : null;
}

/** Up to two initials, skipping joining words. */
export function employerInitials(name: string): string {
  const words = employerKey(name).split(' ').filter((word) => !['and', 'of', 'the'].includes(word));
  return ((words[0]?.[0] ?? '') + (words[1]?.[0] ?? '')).toUpperCase();
}
