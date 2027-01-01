// PDR-0072: which checked profiles answer what an employer needs. Plain code, no AI and no score: every person shown
// comes with the words in their own profile that answer each need, and with what was not found.
import { z } from 'zod';
import { SENIORITY_ORDER, normaliseTerm } from './matching.js';
import { SENIORITIES, ZAMBIA_PROVINCES } from './jobsCatalog.js';
import { withoutPersonal } from './ai/readMatches.js';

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
  /** Mentioned in a sentence that may say the opposite. Never counted as met: the employer reads it and asks. */
  unsure: { need: string; says: string }[];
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
const cut = (word: string) => (word.length > 4 && word.endsWith('ies') ? `${word.slice(0, -3)}y` : word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);
const tokens = (text: string) => normaliseTerm(text).split(' ').filter(Boolean).map(cut);
/** The same words come back in every profile, so each is worked out once. */
const known = new Map<string, string>();
const stem = (word: string) => { let key = known.get(word); if (key === undefined) { key = cut(normaliseTerm(word)); if (known.size > 20_000) known.clear(); known.set(word, key); } return key; };
interface Piece { piece: string; words: { key: string; from: number; to: number }[] }
/** One sentence, skill or bullet each. A dash inside a line ("Sage - beginner") belongs to it; in a list run together ("- one - two") it starts the next. */
const pieces = (fields: string[]) => fields.flatMap((field) => field.split(/\n+/)).flatMap((line) => (/^\s*[-•*]\s/.test(line) ? line.split(/\s+[-•*]\s+/) : line.split(/\s*[•*]\s+/)))
  .flatMap((line) => line.replace(/([.!?;])\s+/g, '$1\u0001').split('\u0001')).map((part) => part.replace(/^[-•*\s]+/, '').trim()).filter(Boolean);
const read = (fields: (string | null)[]): Piece[] => pieces(fields.filter((field): field is string => Boolean(field?.trim())))
  .map((piece) => ({ piece, words: [...piece.matchAll(/[\p{L}\p{N}+#]+/gu)].map((one) => ({ key: stem(one[0]), from: one.index, to: one.index + one[0].length })) }));

/** Where a term stands in a piece, as [first word, last word]. "Shop keeper" finds "shopkeeper" and the other way round. */
function place({ words }: Piece, key: string[]): [number, number] | null {
  const whole = key.join('');
  if (!whole) return null;
  for (let i = 0; i < words.length; i += 1) {
    if (!whole.startsWith(words[i]!.key)) continue;
    let joined = '';
    for (let j = i; j < words.length && joined.length < whole.length; j += 1) { joined += words[j]!.key; if (joined === whole) return [i, j]; }
  }
  return null;
}

/** Said right at the term: they do not have it. */
const DENIED = /\b(?:no|without|zero|never(?: \w+)?|not (?:have|use|used|know|worked with|familiar with)|\w+n['’]t (?:\w+ )?|cannot(?: use)?|lack(?:s|ing)?(?: of)?|no (?:\w+ )?(?:experience|knowledge|skills?|training)(?: \w+)?|know(?:s)? nothing (?:about|of)|unfamiliar with|failed(?: my)?)\s*$/i;
const DENIED_AFTER = /^\s*(?:experience|knowledge|skills?|exams?)?\s*[(:–-]*\s*(?:no|none|nil|zero|never|not|failed|incomplete)\b/i;
/** Good work put in the negative. Taken out before looking for doubt. */
const PRAISE = /\b(?:not only|not just|no criminal record|no (?:prior |previous )?convictions?|(?:with )?no (?:\w+ )?(?:errors?|accidents?|incidents?|mistakes?|delays?|loss(?:es)?|complaints?|supervision|shortages?)|without (?:any |a )?(?:\w+ )?(?:supervision|errors?|accidents?|incidents?|mistakes?|delays?|loss(?:es)?|complaints?|shortages?|help)|never (?:missed|late|lost|failed)(?: an?)?(?: \w+)?|no(?:t)? less than|non-\w+)\b/gi;
/** Anywhere in the sentence, these mean it may say the opposite: they want it, half have it, or someone else did it. */
const DOUBT = /\b(?:no|not|never|without|cannot|\w+n['’]t|lack\w*|zero|none|nil|nothing|yet|unfamiliar|failed|rewrit\w*|resit\w*|incomplete|pending|in progress|ongoing|beginner|learn(?:ing)?(?! and development)|student|stud(?:y|ying)|enrol\w*|registered for|(?:will|about to) (?:start|begin|write|sit|finish|complete)|(?:a)?waiting|attempt\w*|seek\w*|(?:part|level|stage|paper) (?:\d|one|two|three|i+)\b|only|hardly|barely|minimal|observ(?:ed|ing)|shadow\w*|needs? (?:training|to|help|more|some)|needing|want(?:s|ing)? (?:to|a|more)|hop(?:e|es|ing) (?:to|for)|wish\w*|would like|plan(?:s|ning)? to|aim(?:s|ing)? to|eager|willing|aspir\w+|interested (?:in|to)|little|limited|some (?:knowledge|experience)|basic (?:knowledge|idea)|(?:our|their|the|my) \w+ (?:used|uses|did|does|ran|runs|handled|handles|kept|prepared))\b/i;

const MET = 2; const UNSURE = 1;
interface Answer { sure: typeof MET | typeof UNSURE; says: string }
function has(one: Piece, key: string[]): Answer | null {
  const at = place(one, key);
  if (!at) return null;
  const [from, to] = [one.words[at[0]]!.from, one.words[at[1]]!.to];
  const says = quote(one.piece, from, to);
  const plain = one.piece.replace(PRAISE, (words) => ' '.repeat(words.length));
  if (DENIED.test(plain.slice(0, from)) || DENIED_AFTER.test(plain.slice(to))) return null;
  return { sure: DOUBT.test(`${plain.slice(0, from)} ${plain.slice(to)}`) ? UNSURE : MET, says };
}
/** The words around the answer, so the answer itself is always in what is shown. */
function quote(text: string, from: number, to: number): string {
  if (text.length <= 140) return text;
  const start = Math.max(0, Math.min(from - 50, text.length - 138));
  const end = Math.min(text.length, Math.max(start + 138, to));
  const cut = text.slice(start, end);
  return `${start > 0 ? `…${cut.replace(/^\S*\s/, (head) => (start + head.length <= from ? '' : head))}` : cut}${end < text.length ? '…' : ''}`.replace(/\s+\S*…$/, (tail) => (end - tail.length >= to ? '…' : tail));
}

/** In front of a title, these make it another job. */
const LESSER = new Set(['assistant', 'assisting', 'aspiring', 'trainee', 'intern', 'apprentice', 'student', 'deputy', 'vice', 'helper', 'future']);
/** After a title, a word for another worker: "nurse aide", "doctor's receptionist", "engineer office cleaner". */
const WORKER = /(?:er|or|ist|ant|ee|ern|aide|aid|mate|man|woman|clerk|student|attachment|apprentice|secretary|helper)$/;
const NOT_WORKER = new Set('human computer customer water paper power order senior junior center letter career gender supplier silver border poor floor outdoor indoor restaurant plant tower river'.split(' '));
/** Held when it is the job itself. "Driver to the Managing Director" is a driver, and "Assistant to the Accountant" is not an accountant. */
function holdsTitle(title: string, want: string[]): boolean {
  const joins = want.some((word) => ['to', 'of', 'for', 'at'].includes(word));
  return title.split(/[,;/|()–]|\s-\s|\s+(?:and|&|\+)\s+/i).some((part) => {
    const [one] = read([joins ? part : part.split(/\s+(?:to|of|for|at|in|with)\s+/i)[0]!]);
    const at = one && place(one, want);
    if (!one || !at) return false;
    return !one.words.slice(0, at[0]).some((word) => LESSER.has(word.key)) && !one.words.slice(at[1] + 1).some((word) => WORKER.test(word.key) && !NOT_WORKER.has(word.key));
  });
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
  const jobs = person.experience.map((job) => ({ job, all: read([job.title, own(job.description)]) }));
  const headline = read([own(person.headline)]);
  const titles = needs.titles.map(tokens);
  const all = [...read([...person.skills, ...person.languages]), ...jobs.flatMap((one) => one.all), ...headline, ...read([...person.education.map((item) => [item.qualification, item.fieldOfStudy].filter(Boolean).join(', ')), own(person.bio)])];
  const find = (from: Piece[], terms: string[][]): Answer | null => {
    let unsure: Answer | null = null;
    for (const term of terms) for (const one of from) { const answer = has(one, term); if (answer?.sure === MET) return answer; unsure ??= answer; }
    return unsure;
  };
  const heldTitle = (title: string) => titles.some((want) => holdsTitle(title, want));
  const titled = (from: Piece[]) => from.find((one) => heldTitle(one.piece) && !DOUBT.test(one.piece.replace(PRAISE, ' ')))?.piece ?? null;

  const title = person.experience.find((job) => heldTitle(job.title))?.title ?? titled(headline);
  const answers = needs.needs.map((need) => ({ need, terms: [need.words, ...need.also].map(tokens) })).map(({ need, terms }) => ({ need, terms, answer: find(all, terms) }));
  const musts = answers.filter((one) => one.need.must);
  const met = (list: typeof answers) => list.filter((one) => one.answer?.sure === MET).length;
  const near = (list: typeof answers) => list.filter((one) => one.answer).length;
  const mustTerms = musts.flatMap((one) => one.terms);
  const alike = jobs.filter((one) => heldTitle(one.job.title) || find(one.all, mustTerms)?.sure === MET).map((one) => one.job);
  const years = needs.years === null ? null : yearsWorked(alike, thisYear);
  const enoughYears = needs.years === null || years! >= needs.years;
  const gap = needs.level && person.seniority ? Math.abs(SENIORITY_ORDER.indexOf(needs.level) - SENIORITY_ORDER.indexOf(person.seniority as Needs['level'] & string)) : 0;

  // Strong: the work, everything it cannot do without, the years, and about the level. Worth a look: the work, or most of what it needs.
  const sameWork = needs.titles.length === 0 || title !== null;
  const strong = sameWork && met(musts) === musts.length && enoughYears && gap < 2 && (musts.length > 0 || (answers.length === 0 ? title !== null : met(answers) * 2 >= answers.length));
  const possible = title !== null || (near(answers) > 0 && (musts.length > 0 ? near(musts) * 2 >= musts.length : near(answers) * 2 >= answers.length));
  if (!strong && !possible) return null;
  const said = (sure: Answer['sure']) => answers.flatMap((one) => (one.answer?.sure === sure ? [{ need: one.need.words, says: one.answer.says }] : []));
  return {
    fit: strong ? 'strong' : 'possible',
    met: [...(title ? [{ need: needs.titles[0]!, says: title }] : []), ...said(MET)],
    unsure: said(UNSURE),
    missing: [...(needs.titles.length > 0 && !title ? [needs.titles[0]!] : []), ...answers.filter((one) => !one.answer).map((one) => one.need.words)],
    years,
    otherLevel: gap > 0 ? person.seniority : null,
    elsewhere: needs.province && person.province && needs.province !== person.province ? person.province : null,
    weight: (strong ? 1000 : 0) + met(musts) * 20 + met(answers) * 5 + near(answers) + (title ? 15 : 0) + (enoughYears ? 5 : 0) + (needs.province && needs.province === person.province ? 3 : 0) - gap * 2,
  };
}
