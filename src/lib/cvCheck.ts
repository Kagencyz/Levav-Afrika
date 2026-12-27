// PDR-0053: what a careful employer would doubt, found by plain rules. No AI, no cost, and no judgement of the person:
// it only compares what they wrote with what their own profile shows.
import type { CvEducation, CvExperience } from '@/components/cv/CvDocument';

export type RuleFinding =
  | { rule: 'proof'; items: string[] }
  | { rule: 'years'; quote: string; claimed: number; covered: number };

const WORDS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
const YEARS = new RegExp(`(?<![\\p{L}\\p{N}])(\\d{1,2}|${WORDS.join('|')})\\s?\\+?[\\s-]*(?:years|year|yrs)(?![\\p{L}\\p{N}])`, 'giu');
/** Said about work: "15 years of experience", "for 15 years", "experience of over 15 years". Not "a 15 year old" or "a 2 year course". */
const AFTER = /^['’]?\s*(?:of\s+|in\s+|as\s+|working|work\b|(?:[\p{L}-]+\s+){0,3}experience)/iu;
const BEFORE = /(?:\bfor|\bexperience(?:\s+of|\s*:)?|\bworked|\bserved)\s+(?:(?:over|about|almost|nearly|more than|at least|the (?:last|past))\s+)?$/iu;
const NOT_WORK = /^\s*(?:old|of age|course|programme|program|diploma|degree|contract|warranty|of (?:study|studies|training|school|age))/iu;

/** Whole years in which the listed jobs show work. Overlaps count once, and a job with no end is given the benefit of the doubt. */
export function yearsCovered(jobs: Pick<CvExperience, 'startYear' | 'endYear' | 'isCurrent'>[], thisYear: number): number {
  const worked = new Set<number>();
  for (const job of jobs) for (let year = job.startYear; year <= Math.min(job.isCurrent ? thisYear : job.endYear ?? thisYear, thisYear); year += 1) worked.add(year);
  return worked.size;
}

export function yearsClaims(text: string): { quote: string; claimed: number }[] {
  return [...text.matchAll(YEARS)].flatMap((match) => {
    const after = text.slice(match.index + match[0].length, match.index + match[0].length + 60);
    const before = text.slice(Math.max(0, match.index - 40), match.index);
    if (NOT_WORK.test(after) || !(AFTER.test(after) || BEFORE.test(before))) return [];
    const said = match[1]!.toLowerCase();
    return [{ quote: match[0].trim(), claimed: /\d/.test(said) ? Number(said) : WORDS.indexOf(said) + 1 }];
  });
}

const plain = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const named = (item: CvEducation) => `${[item.qualification, item.fieldOfStudy].filter(Boolean).join(', ')} (${item.institution})`;

/** `letter` given: only what that letter says. Without it: the CV. */
export function checkRules(profile: { headline?: string | null; summary?: string | null; experience: CvExperience[]; education: CvEducation[] }, letter?: string, thisYear = new Date().getFullYear()): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const text = letter ?? [profile.headline, profile.summary, ...profile.experience.map((job) => job.description)].filter(Boolean).join('\n');
  const covered = yearsCovered(profile.experience, thisYear);
  const [claim] = yearsClaims(text).filter(({ claimed }) => claimed > covered).sort((a, b) => b.claimed - a.claimed);
  if (claim) findings.push({ rule: 'years', ...claim, covered });
  const said = letter === undefined ? null : ` ${plain(letter)} `;
  const items = profile.education.filter((item) => !said || said.includes(` ${plain(item.institution)} `) || said.includes(` ${plain([item.qualification, item.fieldOfStudy].filter(Boolean).join(' '))} `)).map(named);
  if (items.length > 0) findings.push({ rule: 'proof', items });
  return findings;
}
