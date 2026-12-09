// Pure constants shared by the talent router and the web app (no server imports).

export const TALENT_AVAILABILITY = ['now', 'within_month', 'open_to_offers', 'not_looking'] as const;

/** Zambia's widely used languages first, then common regional ones. */
export const TALENT_LANGUAGES = [
  'English',
  'Bemba',
  'Nyanja',
  'Tonga',
  'Lozi',
  'Kaonde',
  'Lunda',
  'Luvale',
  'Tumbuka',
  'Swahili',
  'Portuguese',
  'French',
] as const;

export const TALENT_PAGE_SIZE = 20;

/** Fields a profile needs before it can be submitted for vetting. */
export const VETTING_MINIMUM = ['headline', 'province', 'phone', 'skills', 'experience'] as const;
