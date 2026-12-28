/**
 * PDR-0058: jobs Levav does not go looking for. The owner does not want work in alcohol (breweries,
 * bars, clubs) or gambling (casinos, betting, lotteries) brought in.
 *
 * What the job is comes from its title, and what the business is from its name or from how the advert
 * introduces it. A passing mention never counts: a hotel with a bar, a guard who has worked at casinos
 * and a counsellor who helps people stop drinking all stay.
 */
const words = (list: string[]) => new RegExp(list.map((word) => `(?<![a-z0-9])(?:${word})(?![a-z0-9])`).join('|'), 'i');

const GAMBLING = [
  'casinos?', 'betting', 'gambling (?:shop|company|hall|house)s?', 'lotter(?:y|ies)', 'lotto', 'sports ?books?', 'bookmakers?', 'slot machines?', 'croupiers?', 'gaming (?:floor|hall|attendant|tables?)',
  '(?:premier|bola|castle|sporty|mel|1x|22)[ -]?bet', 'bet ?(?:way|pawa|lion|ika|in)', 'gal ?sport',
];
const ALCOHOL = [
  'brewer(?:y|ies|s)?(?! (?:&|and) sons)', 'brewing', '(?<!de )beers?', 'lagers?', 'liquors?', 'wines?', 'winery', 'whisk(?:e)?y', 'vodka', 'spirits', 'distiller(?:y|ies|s)?', 'chibuku', 'alcoholic (?:drinks?|beverages?)', 'ab ?inbev', 'diageo',
  'taverns?', 'shebeens?', 'pubs?', 'night ?clubs?',
];
const BAR_WORK = ['cocktails?', 'mixologists?', 'bar ?tenders?', 'bar(?:man|men|maids?|woman|women|keepers?|backs?)'];
/** A drinks bar. Not steel bars, bar codes, the legal bar, or a juice, coffee or nail bar. */
const BAR = '(?<!(?:steel|reinforcement|rebar|juice|snack|coffee|espresso|tea|salad|milk|food|nail|brow|lash|beauty|of the|to the|zambian)[ -])bars?(?![ -]*(?:fix|fit|bend|cut|cod|chart|assoc|council|exam|admission|stool))';

const JOB = words([...GAMBLING, ...ALCOHOL, ...BAR_WORK, `${BAR}[ -]+(?:attendant|staff|manager|supervisor|assistant|lady|ladies|hand|waiter|waitress|server|person|cashier|steward)s?`]);
const GAMBLING_NAME = words(GAMBLING);
const DRINKING_PLACE = words([...ALCOHOL, BAR]);
/** These have many kinds of work, so a bar among what they offer does not decide it. A casino in the name does. */
const HOSPITALITY = /(?<![a-z])(?:hotels?|lodges?|restaurants?|resorts?|caf(?:e|é)s?|guest ?houses?|motels?|camps?|safaris?|grill|kitchen|catering)(?![a-z])/i;
const SORT = '(?:betting (?:shop|company|house|firm|outlet|operator)|(?:sports|online) betting|casino|brewery|brewer|night ?club|tavern|pub|liquor (?:store|shop)|bottle store)';
/** "A retail betting shop in Lusaka is hiring", or "Acme is a leading sports betting company". */
const INTRODUCED = new RegExp(`^(?:an?|the|our|this)?\\s*(?:[\\w-]+ ){0,3}${SORT}\\b|\\b(?:is|are) (?:an?|the|one of) (?:[\\w'’-]+ ){0,5}${SORT}\\b`, 'i');

export function againstOurValues(job: { title: string; employerName?: string | null; description?: string | null }): boolean {
  const plain = (text: string | null | undefined) => (text ?? '').replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  const title = plain(job.title);
  if (JOB.test(title)) return true;
  // A link title often carries the employer too: "Waiter, Lakeside Restaurant & Bar".
  for (const name of [title, plain(job.employerName)]) {
    if (GAMBLING_NAME.test(name) || (DRINKING_PLACE.test(name) && !HOSPITALITY.test(name))) return true;
  }
  const first = plain(job.description).split(/(?<=[.!?]) /)[0]!.slice(0, 300);
  const match = INTRODUCED.exec(first);
  return match !== null && !HOSPITALITY.test(first);
}
