// PDR-0053: AI may tidy a member's words, never add to them. Every word that carries meaning must be the member's own,
// from the right job, with its number still beside what it counted. It refuses a lot, on purpose: the member then
// simply keeps their own words.

/** Words that carry no claim, with the plain verbs that only join a duty to a sentence. */
const PLAIN = new Set(`a an and the for with from into over of in on at to by as or but that this these those their they them then than have has had was were are is be been being every each other some many more also both
while when where which who whom about after before during through within between since until now present currently previously recently there here it its he she his her i me my we our us you your
work works worked working job jobs role roles duties duty include includes including carry carries carried out perform performs performed do does did done doing prepare prepares prepared
serve serves served help helps helped helping assist assists assisted assisting support supports supported supporting
against hold holds held saw
skilled skills skill knowledge know knows able experience experienced use uses used using per week weekly day daily month monthly year yearly years new time part`.split(/\s+/));
const HELPING = /\b(?:help(?:s|ed|ing|er)?|assist(?:s|ed|ing|ant)?|support(?:s|ed|ing)?|under|intern\w*|trainee|attach\w*|shadow\w*|learn\w*|volunteer(?:ed|ing))\b/iu;
const NEGATIVE = /\b(?:not|never|no|nor|none|without|unable|unfinished|incomplete|pending|failed|stopped|cannot|dropped|except)\b|n['’]t\b/iu;
const NUMBER = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
/** Different forms of one word. Nothing here is a bigger claim than its partner. */
const FORMS: Record<string, string> = { sold: 'sell', taught: 'teach', led: 'lead', built: 'build', kept: 'keep', ran: 'run', made: 'make', drove: 'drive', driv: 'drive', bought: 'buy', wrote: 'write', written: 'write', grew: 'grow', won: 'win', guy: 'person', people: 'person', worker: 'person', colleague: 'person', staff: 'person', member: 'person', kid: 'child', children: 'child' };

/** Endings go the same way for every form, so sell, selling and sold meet. */
export function stem(word: string): string {
  let base = word;
  if (base.length > 4) base = base.replace(/ies$/, 'y');
  if (base.length > 3) base = base.replace(/(?<=[^su])s$/, '');
  if (Object.hasOwn(FORMS, base)) base = FORMS[base]!;
  else {
    base = base.length > 5 ? base.replace(/ing$|ed$/, '') : base.length > 4 ? base.replace(/ed$/, '') : base;
    if (base.length > 4) base = base.replace(/ly$/, '');
    if (Object.hasOwn(FORMS, base)) base = FORMS[base]!;
  }
  base = base.replace(/([bdgklmnprt])\1$/, '$1');
  return (base.length > 3 ? base.replace(/e$/, '') : base).replace(/i$/, 'y');
}
const tokens = (text: string): string[] => (text.normalize('NFKC').toLowerCase().replace(/(?<=\d)[,\s](?=\d{3}\b)/g, '').replace(/['’]s\b/g, '').match(/\d+(?:\.\d+)?|%|[\p{L}]+/gu) ?? []).map((word) => (NUMBER.includes(word) ? String(NUMBER.indexOf(word) + 1) : word));
const meaning = (text: string): string[] => tokens(text).filter((word) => /\p{L}/u.test(word) && !PLAIN.has(word)).map(stem);
const isYear = (word: string) => /^(?:19|20)\d{2}$/.test(word);

/** Each number with what it counts: "12 volunteers", "61 %". */
function counts(text: string): string[] {
  const all = tokens(text);
  return all.flatMap((word, i) => {
    if (!/^\d/.test(word) || isYear(word)) return [];
    const next = all.slice(i + 1, i + 4).find((other) => other === '%' || (/\p{L}/u.test(other) && !['of', 'the', 'new', 'more', 'other', 'and', 'to'].includes(other)));
    return [`${word} ${next ? (next === '%' ? '%' : stem(next)) : ''}`];
  });
}
const yearsIn = (text: string) => tokens(text).filter(isYear);

export const hasNegative = (text: string): boolean => NEGATIVE.test(text);

/** Whether `suggestion` uses only words, counts and years that `source` has. */
export function onlyTheirWords(suggestion: string, source: string): boolean {
  if (hasNegative(suggestion)) return false;
  const own = new Set(meaning(source));
  if (meaning(suggestion).some((word) => !own.has(word))) return false;
  const said = new Set(counts(source));
  if (counts(suggestion).some((count) => !said.has(count))) return false;
  const years = new Set(yearsIn(source));
  return yearsIn(suggestion).every((year) => years.has(year));
}

const clauses = (text: string): string[] => text.split(/[\n;,]|\.(?:\s|$)|\band\b/iu).map((part) => part.trim()).filter(Boolean);

/** A new wording for one job: only its own facts, all of them, and help stays help. */
export function rewordsJob(lines: string[], description: string, heading: string): boolean {
  const text = lines.join('\n');
  if (hasNegative(description) || lines.some((line) => !onlyTheirWords(line, `${description}\n${heading}`))) return false;
  const now = new Set(meaning(text));
  for (const part of clauses(description)) {
    const words = meaning(part);
    if (words.length > 0 && words.filter((word) => now.has(word)).length * 2 < words.length) return false;
  }
  if (counts(description).some((count) => !counts(text).includes(count))) return false;
  // Where the member only helped, each line about it must still say so.
  const helped = clauses(description).filter((part) => HELPING.test(part)).flatMap(meaning);
  const alone = new Set(clauses(description).filter((part) => !HELPING.test(part)).flatMap(meaning));
  return lines.every((line) => HELPING.test(line) || !meaning(line).some((word) => helped.includes(word) && !alone.has(word)));
}

/** A headline names the work: each part must sit inside one title, skill or field of study. */
export function namesTheWork(headline: string, sources: string[]): boolean {
  if (/\d/.test(headline) || hasNegative(headline)) return false;
  const known = sources.map((source) => new Set(meaning(source)));
  const parts = headline.split(/[,;·|/&–—]|\b(?:and|with|in|skilled|experienced|skills|experience|plus)\b/iu).map(meaning).filter((words) => words.length > 0);
  return parts.length > 0 && parts.every((words) => known.some((source) => words.every((word) => source.has(word))));
}

export interface SummaryJob { title: string; organisation: string; years: string; description: string | null }
/** A summary may name one employer in a sentence, and then only that job's facts. Other sentences rest on titles, skills and studies. */
export function summarises(summary: string, jobs: SummaryJob[], general: string[], own: string | null): boolean {
  if (hasNegative([own ?? '', ...general, ...jobs.map((job) => job.description ?? '')].join('\n'))) return false;
  const shared = [own ?? '', ...general].join('\n');
  return summary.split(/(?<=[.!?])\s+/).filter((part) => part.trim()).every((sentence) => {
    const words = new Set(meaning(sentence));
    const named = jobs.filter((job) => { const org = meaning(job.organisation); return org.length > 0 && org.every((word) => words.has(word)); });
    if (named.length > 1) return false;
    const job = named[0];
    if (!job) return onlyTheirWords(sentence, `${shared}\n${jobs.map((one) => one.title).join('\n')}`);
    // What they only helped with stays on the job, where the wording says so.
    const alone = clauses(job.description ?? '').filter((part) => !HELPING.test(part)).join('\n');
    return onlyTheirWords(sentence, `${job.title}\n${job.organisation}\n${job.years}\n${alone}\n${general.join('\n')}`);
  });
}
