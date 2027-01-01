// PDR-0072: which checked profiles answer what an employer needs. Plain code, no AI and no score: every person shown
// comes with the words in their own profile that answer each need, and with what was not found.
import { z } from 'zod';
import { SENIORITIES, ZAMBIA_PROVINCES } from './jobsCatalog.js';
import { DENIES, pieces } from './ai/readMatches.js';
import { normaliseTerm } from './matching.js';

const words = (max: number) => z.string().trim().min(1).max(max);
export const needsSchema = z.object({
  titles: z.array(words(60)).max(8),
  needs: z.array(z.object({ words: words(80), also: z.array(words(50)).max(10), must: z.boolean() }).strict()).max(8),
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
  years: number | null;
  elsewhere: string | null;
  /** Ordering only. Never sent to the browser. */
  weight: number;
}

/** "Accounts clerks" and "accounts clerk" are one term. */
const stem = (word: string) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);
const tokens = (text: string) => normaliseTerm(text).split(' ').filter(Boolean).map(stem);
const holds = (text: string[], term: string[]) => term.length > 0 && text.some((_, i) => term.every((word, j) => text[i + j] === word));
const clip = (text: string) => (text.length <= 140 ? text : `${text.slice(0, 139).replace(/\s+\S*$/, '')}…`);

/** Calendar years with any work in them, so two jobs at once are not counted twice. */
export function yearsWorked(experience: FitProfile['experience'], thisYear: number): number {
  const spans = experience.map((job) => [job.startYear, job.isCurrent ? thisYear : job.endYear ?? job.startYear] as const).sort((a, b) => a[0] - b[0]);
  let [total, until] = [0, -Infinity];
  for (const [from, to] of spans) { if (to > until) { total += to - Math.max(from, until); until = to; } }
  return total;
}

export function talentFit(needs: Needs, person: FitProfile, thisYear: number): Fit | null {
  const split = (fields: (string | null)[]) => pieces(fields.filter((field): field is string => Boolean(field?.trim()))).filter((piece) => !DENIES.test(piece)).map((piece) => ({ piece, tokens: tokens(piece) }));
  const roles = split([...person.experience.map((job) => job.title), person.headline]);
  const all = [...split([...person.skills, ...person.languages]), ...roles, ...split([...person.experience.map((job) => job.description), ...person.education.map((item) => [item.qualification, item.fieldOfStudy].filter(Boolean).join(', ')), person.bio])];
  const find = (from: typeof all, terms: string[]) => { for (const term of terms) { const key = tokens(term); const hit = from.find((one) => holds(one.tokens, key)); if (hit) return clip(hit.piece); } return null; };

  const title = find(roles, needs.titles);
  const answers = needs.needs.map((need) => ({ need, says: find(all, [need.words, ...need.also]) }));
  const musts = answers.filter((one) => one.need.must);
  const metMusts = musts.filter((one) => one.says).length;
  const metAny = answers.filter((one) => one.says).length;
  const years = needs.years === null ? null : yearsWorked(person.experience, thisYear);
  const enoughYears = needs.years === null || years! >= needs.years;

  // Strong: the work, everything it cannot do without, and the years. Worth a look: the work, or most of what it needs.
  const sameWork = needs.titles.length === 0 || title !== null;
  const strong = sameWork && metMusts === musts.length && enoughYears && (musts.length > 0 ? true : answers.length === 0 ? title !== null : metAny * 2 >= answers.length);
  const possible = title !== null || (answers.length > 0 && metAny > 0 && (musts.length > 0 ? metMusts * 2 >= musts.length : metAny * 2 >= answers.length));
  if (!strong && !possible) return null;
  return {
    fit: strong ? 'strong' : 'possible',
    met: [...(title ? [{ need: needs.titles[0]!, says: title }] : []), ...answers.flatMap((one) => (one.says ? [{ need: one.need.words, says: one.says }] : []))],
    missing: answers.filter((one) => !one.says).map((one) => one.need.words),
    years,
    elsewhere: needs.province && person.province && needs.province !== person.province ? person.province : null,
    weight: (strong ? 1000 : 0) + metMusts * 20 + metAny * 5 + (title ? 15 : 0) + (enoughYears ? 5 : 0) + (needs.province && needs.province === person.province ? 3 : 0) + (needs.level && needs.level === person.seniority ? 2 : 0),
  };
}
