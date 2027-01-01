// PDR-0072: which checked profiles answer what an employer needs. Plain code, no AI and no score: every person shown
// comes with the words in their own profile that answer each need, and with what was not found.
import { z } from 'zod';
import { SENIORITY_ORDER, normaliseTerm } from './matching.js';
import { SENIORITIES, ZAMBIA_PROVINCES } from './jobsCatalog.js';
import { pieces, withoutPersonal } from './ai/readMatches.js';

const words = (max: number) => z.string().trim().min(1).max(max);
export const needsSchema = z.object({
  titles: z.array(words(60)).max(6),
  needs: z.array(z.object({ words: words(80), also: z.array(words(50)).max(5), must: z.boolean() }).strict()).max(6),
  years: z.number().int().min(1).max(40).nullable(),
  level: z.enum(SENIORITIES).nullable(),
  province: z.enum(ZAMBIA_PROVINCES).nullable(),
}).strict();
export type Needs = z.infer<typeof needsSchema>;

export interface FitProfile {
  headline: string | null; bio: string | null; skills: string[]; languages: string[]; seniority: string | null; province: string | null;
  experience: { title: string; description: string | null; startYear: number; endYear: number | null; isCurrent: boolean }[];
  education: { qualification: string; fieldOfStudy: string | null }[];
}
export interface Fit {
  fit: 'strong' | 'possible';
  /** What the employer asked for, and the words in the profile that answer it. */
  met: { need: string; says: string }[];
  /** Not found in the profile. The person may still have it. */
  missing: string[];
  /** Years of work like this, not of any work. */
  years: number | null;
  /** Their own level, when it is not the one asked for. */
  otherLevel: string | null;
  elsewhere: string | null;
  /** Ordering only. Never sent to the browser. */
  weight: number;
}

/** "Accounts clerks" and "accounts clerk" are one term, and so are "salaries" and "salary". */
const stem = (word: string) => (word.length > 4 && word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);
const tokens = (text: string) => normaliseTerm(text).split(' ').filter(Boolean).map(stem);
interface Piece { piece: string; words: { key: string; from: number; to: number }[] }
const read = (fields: (string | null)[]): Piece[] => pieces(fields.filter((field): field is string => Boolean(field?.trim())))
  .map((piece) => ({ piece, words: [...piece.matchAll(/[\p{L}\p{N}+#]+/gu)].map((one) => ({ key: stem(normaliseTerm(one[0])), from: one.index, to: one.index + one[0].length })) }));

/** Where a term stands in a piece, as [first word, last word]. "Shop keeper" finds "shopkeeper" and the other way round. */
function place({ words }: Piece, term: string): [number, number] | null {
  const key = tokens(term);
  const whole = key.join('');
  if (!whole) return null;
  for (let i = 0; i < words.length; i += 1) for (let size = 1; size <= key.length + 1 && i + size <= words.length; size += 1) if (words.slice(i, i + size).map((one) => one.key).join('') === whole) return [i, i + size - 1];
  return null;
}

/** Words just before a term, in the same clause, that say the person does not have it, or someone else does. */
const LACKS = /\b(?:not(?! only)|never|cannot|\w+n['’]t|no (?:\w+ )?(?:experience|knowledge|skills?|training)|without (?:any )?(?:experience|knowledge|training)|lack\w*|yet to|(?:want|hope|hoping|wish|like|plan|planning|aim|eager|willing|ready|able) to (?:learn|study|use|become|get|be)|to learn|still learning|aspir\w+|interested in|(?:little|limited|some) (?:knowledge|experience)|unfamiliar|failed|my (?:manager|boss|supervisor|colleagues?|husband|wife|father|mother|brother|sister))\b/i;
const LACKS_AFTER = /^\s*[(,:-]?\s*(?:failed|not (?:yet )?(?:completed|finished|passed)|incomplete|in progress|ongoing|none|nil)\b/i;
function has(one: Piece, term: string): string | null {
  const at = place(one, term);
  if (!at) return null;
  const [from, to] = [one.words[at[0]]!.from, one.words[at[1]]!.to];
  const clause = one.piece.slice(0, from).split(/[;:]|\bbut\b|\bhowever\b|,(?!\s*(?:or|and)\b)/i).at(-1)!;
  if (LACKS.test(clause) || LACKS_AFTER.test(one.piece.slice(to))) return null;
  return quote(one.piece, from, to);
}
/** The words around the answer, so the answer itself is always in what is shown. */
function quote(text: string, from: number, to: number): string {
  if (text.length <= 140) return text;
  const start = Math.max(0, Math.min(from - 50, text.length - 138));
  const end = Math.min(text.length, Math.max(start + 138, to));
  const cut = text.slice(start, end);
  return `${start > 0 ? `…${cut.replace(/^\S*\s/, (head) => (start + head.length <= from ? '' : head))}` : cut}${end < text.length ? '…' : ''}`.replace(/\s+\S*…$/, (tail) => (end - tail.length >= to ? '…' : tail));
}

/** "Assistant to the Accountant" and "aspiring electrician" are not an accountant and an electrician. */
const LESSER = new Set(['assistant', 'assisting', 'aspiring', 'trainee', 'intern', 'apprentice', 'student', 'deputy', 'junior', 'helper', 'attachment', 'graduate', 'to', 'future']);
function holdsTitle(one: Piece, title: string): boolean {
  const at = place(one, title);
  if (!at) return false;
  const own = new Set(tokens(title));
  return !one.words.some((word, i) => (i < at[0] || i > at[1]) && LESSER.has(word.key) && !own.has(word.key)) && !LACKS.test(one.piece);
}

/** Calendar years with any work in them, so two jobs at once are not counted twice. */
export function yearsWorked(experience: FitProfile['experience'], thisYear: number): number {
  const spans = experience.map((job) => [job.startYear, job.isCurrent ? thisYear : job.endYear ?? job.startYear] as const).sort((a, b) => a[0] - b[0]);
  let [total, until] = [0, -Infinity];
  for (const [from, to] of spans) { if (to > until) { total += to - Math.max(from, until); until = to; } }
  return total;
}

export function talentFit(needs: Needs, person: FitProfile, thisYear: number): Fit | null {
  // Sentences about the person's own age, family, faith or health are never an answer and never shown as one.
  const own = (text: string | null) => (text ? withoutPersonal(text) : null);
  const jobs = person.experience.map((job) => ({ job, title: read([job.title]), all: read([job.title, own(job.description)]) }));
  const headline = read([own(person.headline)]);
  const all = [...read([...person.skills, ...person.languages]), ...jobs.flatMap((one) => one.all), ...headline, ...read([...person.education.map((item) => [item.qualification, item.fieldOfStudy].filter(Boolean).join(', ')), own(person.bio)])];
  const find = (from: Piece[], terms: string[]) => { for (const term of terms) for (const one of from) { const says = has(one, term); if (says) return says; } return null; };
  const titled = (from: Piece[]) => from.find((one) => needs.titles.some((title) => holdsTitle(one, title)))?.piece ?? null;

  const title = titled(jobs.flatMap((one) => one.title)) ?? titled(headline);
  const answers = needs.needs.map((need) => ({ need, says: find(all, [need.words, ...need.also]) }));
  const musts = answers.filter((one) => one.need.must);
  const metMusts = musts.filter((one) => one.says).length;
  const metAny = answers.filter((one) => one.says).length;
  const terms = musts.flatMap((one) => [one.need.words, ...one.need.also]);
  const alike = jobs.filter((one) => (needs.titles.length > 0 ? titled(one.title) !== null : false) || find(one.all, terms) !== null).map((one) => one.job);
  const years = needs.years === null ? null : yearsWorked(alike, thisYear);
  const enoughYears = needs.years === null || years! >= needs.years;
  const gap = needs.level && person.seniority ? Math.abs(SENIORITY_ORDER.indexOf(needs.level) - SENIORITY_ORDER.indexOf(person.seniority as Needs['level'] & string)) : 0;

  // Strong: the work, everything it cannot do without, the years, and about the level. Worth a look: the work, or most of what it needs.
  const sameWork = needs.titles.length === 0 || title !== null;
  const strong = sameWork && metMusts === musts.length && enoughYears && gap < 2 && (musts.length > 0 || (answers.length === 0 ? title !== null : metAny * 2 >= answers.length));
  const possible = title !== null || (metAny > 0 && (musts.length > 0 ? metMusts * 2 >= musts.length : metAny * 2 >= answers.length));
  if (!strong && !possible) return null;
  return {
    fit: strong ? 'strong' : 'possible',
    met: [...(title ? [{ need: needs.titles[0]!, says: title }] : []), ...answers.flatMap((one) => (one.says ? [{ need: one.need.words, says: one.says }] : []))],
    missing: [...(needs.titles.length > 0 && !title ? [needs.titles[0]!] : []), ...answers.filter((one) => !one.says).map((one) => one.need.words)],
    years,
    otherLevel: gap > 0 ? person.seniority : null,
    elsewhere: needs.province && person.province && needs.province !== person.province ? person.province : null,
    weight: (strong ? 1000 : 0) + metMusts * 20 + metAny * 5 + (title ? 15 : 0) + (enoughYears ? 5 : 0) + (needs.province && needs.province === person.province ? 3 : 0) - gap * 2,
  };
}
