// PDR-0053: AI may tidy a member's words. It may not add to them, and it may not leave any out: "Student Nurse" without
// "Student" and "refused to handle cash" without "refused" are new claims made only by taking a word away.
// So new wording must be the member's own words, all of them, nearly in the same order. Only small joining words may
// change. It refuses a lot, on purpose: the member then simply keeps their own words.

/** Words that can come or go without changing what is claimed. Not here, because they do change it: by, not, me, until, before, over, about, under, new, part, day, week. */
const JOINING = new Set(`a an and the for with from into of in on at to as or but that this these those their they them then than have has had was were are is be been being also both
while when where which who against i my our we us also there here it its since now present currently previously
work works worked working job jobs role roles duties duty include includes including carry carries carried out perform performs performed do does did done doing prepare prepares prepared serve serves served serving
skilled skills skill knowledge know knows able hold holds held saw every each per using use uses used`.split(/\s+/));
const NUMBER = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
/** Forms of one word. Nothing here is a bigger claim than its partner. */
const FORMS: Record<string, string> = { sold: 'sell', taught: 'teach', led: 'lead', built: 'build', kept: 'keep', ran: 'run', made: 'make', drove: 'drive', driv: 'drive', bought: 'buy', wrote: 'write', written: 'write', grew: 'grow', won: 'win', guy: 'person', people: 'person', staff: 'person', kid: 'child', children: 'child' };
/** Plans, wishes and things in the past or the balance. A tidy sentence could make them sound done, so that text is left as it is. */
const UNSURE = /\b(?:not|never|no|nor|none|without|unable|unfinished|incomplete|pending|fail\w*|cannot|refus\w*|declin\w*|hop(?:e|es|ed|ing)|want\w*|wish\w*|plan(?:s|ned|ning)?|aim\w*|aspir\w*|intend\w*|appl(?:y|ied|ying)|will|would|could|should|may|might|almost|nearly|hardly|rarely|barely|little|target\w*|goal\w*|used to|supposed|expected|except|instead)\b|n['’]t\b/iu;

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
/** For titles and skills only the plural may change: "Nursing" is a skill and "Nurse" is a licence. */
const plural = (word: string): string => (word.length > 3 ? word.replace(/ies$/, 'y').replace(/(?<=[^su])s$/, '') : word);

const tokens = (text: string): string[] => (text.normalize('NFKC').toLowerCase().replace(/\b(bachelor|master)(?:['’]?s)?(?: degree)?\b/g, '$1').replace(/(?<=\d)[,\s](?=\d{3}\b)/g, '').replace(/['’]s\b/g, '').match(/\d+(?:\.\d+)?|%|[\p{L}]+(?:\+\+|#)?/gu) ?? []).map((word) => (NUMBER.includes(word) ? String(NUMBER.indexOf(word) + 1) : word));
const carrying = (text: string): string[] => tokens(text).filter((word) => !JOINING.has(word));

/** The same words, each at most two places from where it stood, with the numbers in the same order. */
function tidied(now: string[], own: string[]): boolean {
  if (now.length !== own.length) return false;
  const digits = (words: string[]) => words.filter((word) => /^\d/.test(word)).join(' ');
  if (digits(now) !== digits(own)) return false;
  const free = own.map((word) => ({ word, used: false }));
  return now.every((word, at) => {
    const found = free.findIndex((other, place) => !other.used && other.word === word && Math.abs(place - at) <= 2);
    if (found < 0) return false;
    free[found]!.used = true;
    return true;
  });
}

export const isUnsure = (text: string): boolean => UNSURE.test(text);

/** New wording for one job: every line is a tidied stretch of the description, and together they cover all of it. */
export function rewordsJob(lines: string[], description: string): boolean {
  if (isUnsure(description) || lines.some(isUnsure)) return false;
  const own = carrying(description).map(stem);
  const used = own.map(() => false);
  for (const line of lines) {
    const now = carrying(line).map(stem);
    if (now.length === 0) return false;
    const at = own.findIndex((_, start) => start + now.length <= own.length && !used.slice(start, start + now.length).includes(true) && tidied(now, own.slice(start, start + now.length)));
    if (at < 0) return false;
    used.fill(true, at, at + now.length);
  }
  return own.length > 0 && !used.includes(false);
}

type Unit = { words: string[]; form: (word: string) => string };
const exact = (text: string): Unit => ({ words: carrying(text).map(plural), form: plural });
const loose = (text: string): Unit => ({ words: carrying(text).map(stem), form: stem });

/** Whether the text is made only of whole units, one after another. */
function madeOf(words: string[], units: Unit[]): boolean {
  const usable = units.filter((unit) => unit.words.length > 0);
  const reached = [true, ...words.map(() => false)];
  for (let start = 0; start < words.length; start += 1) {
    if (!reached[start]) continue;
    for (const unit of usable) if (tidied(words.slice(start, start + unit.words.length).map(unit.form), unit.words)) reached[start + unit.words.length] = true;
  }
  return words.length > 0 && reached[words.length]!;
}

/** A headline joins whole titles, skills and studies. */
export function namesTheWork(headline: string, sources: string[]): boolean {
  return !/\d/.test(headline) && !isUnsure(headline) && madeOf(carrying(headline), sources.filter((source) => !isUnsure(source)).map(exact));
}

const clauses = (text: string | null): string[] => (text ?? '').split(/[\n;]|\.(?:\s|$)/u).flatMap((sentence) => {
  const whole = sentence.trim();
  if (!whole || isUnsure(whole)) return [];
  return [whole, ...whole.split(/,|\band\b/iu).map((part) => part.trim())].filter(Boolean);
});
/** "Bachelor, Development Studies, UNZA" may be given whole, or without its last parts. */
const studyUnits = (study: string): Unit[] => (isUnsure(study) ? [] : study.split(', ').map((_, i, parts) => exact(parts.slice(0, i + 1).join(' '))));

export interface SummaryJob { title: string; organisation: string; /** "2021 to now" */ years: string; description: string | null }
/** A sentence of a summary may name one employer, with that job's whole title and its facts. Other sentences rest on titles, skills and studies. */
export function summarises(summary: string, jobs: SummaryJob[], known: { headline: string | null; skills: string[]; studies: string[]; summary: string | null }): boolean {
  if (isUnsure(summary)) return false;
  const general = [...[known.headline ?? '', ...known.skills].filter((text) => !isUnsure(text)).map(exact), ...known.studies.flatMap(studyUnits), ...clauses(known.summary).map(loose)];
  return summary.split(/(?<=[.!?])\s+/).filter((part) => part.trim()).every((sentence) => {
    const said = ` ${tokens(sentence).join(' ')} `;
    const named = jobs.filter((job) => job.organisation.trim() && said.includes(` ${tokens(job.organisation).join(' ')} `));
    if (named.length > 1) return false;
    const job = named[0];
    if (!job) return madeOf(carrying(sentence), [...general, ...jobs.map((one) => exact(one.title))]);
    const current = /\bnow\b/.test(job.years);
    const years = (text: string) => tokens(text).filter((word) => /^(?:19|20)\d{2}$/.test(word));
    const [start] = years(job.years);
    // A job that ended is not told as one that goes on, nor the other way round.
    if (!current && /\b(?:since|now|present|currently)\b/iu.test(sentence)) return false;
    if (current && /\bpreviously\b/iu.test(sentence)) return false;
    const given = years(sentence);
    if (given.length > 0 && given.join(' ') !== years(job.years).join(' ') && given.join(' ') !== start) return false;
    if (given.length === 1 && !new RegExp(`\\b(?:since|from) ${start}\\b`, 'iu').test(sentence)) return false;
    const undated = carrying(sentence).filter((word) => !given.includes(word));
    return madeOf(undated, [exact(job.title), exact(job.organisation), ...clauses(job.description).map(loose), ...general]);
  });
}
