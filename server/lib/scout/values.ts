/**
 * PDR-0058: jobs Levav does not go looking for. The owner does not want work in
 * alcohol (breweries, bars, clubs) or gambling (casinos, betting, lotteries) brought in.
 * The employer's name and the job title are read closely. The description counts only
 * for words that say what the business is, so a lodge or restaurant that happens to
 * have a bar is not left out.
 */
const NAMED = new RegExp(
  [
    'casinos?', 'betting', '(?!alphabet|tibet)[a-z0-9]*bet(?:way|pawa|lion|ika)?', 'gambl\\w*', 'lotter(?:y|ies)', 'lotto', 'sports ?books?', 'bookmak\\w*', 'slot machines?',
    'brewer(?:y|ies|s)?', 'brewing', 'beers?', 'liquors?', 'wines?', 'winery', 'distiller(?:y|ies|s)?', 'chibuku', 'alcohol\\w*', 'cocktails?', 'mixologists?',
    // Not bar benders, bar codes or the legal bar.
    'bars?(?![ -]?(?:bend|cod|assoc|council|exam))', 'bartenders?', 'bar(?:man|men|maid|maids)', 'taverns?', 'shebeens?', 'pubs?', 'night ?clubs?',
  ].map((word) => `(?<![a-z0-9])(?:${word})(?![a-z0-9])`).join('|'),
  'i',
);
const BUSINESS = /(?<![a-z0-9])(?:betting (?:shop|compan|house|outlet)|sports betting|casinos?|gambling|brewer(?:y|ies)|night ?clubs?|(?:alcoholic|liquor) (?:beverages?|drinks?|stores?|shops?|brands?))/i;

export function againstOurValues(job: { title: string; employerName?: string | null; description?: string | null }): boolean {
  return NAMED.test(`${job.employerName ?? ''} | ${job.title}`.replace(/_/g, ' ')) || BUSINESS.test(job.description ?? '');
}
