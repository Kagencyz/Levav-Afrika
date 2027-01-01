// PDR-0053: what a careful employer would doubt, found by plain rules. No AI, no cost, and no judgement of the person:
// it only compares what they wrote with what their own profile shows.
import type { CvEducation, CvExperience } from '@/components/cv/CvDocument';

export type RuleFinding =
  | { rule: 'proof'; items: string[] }
  | { rule: 'years'; quote: string; claimed: number; covered: number };

const UNITS = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty'.split(' ');
// No lookbehind here or below: iPhones older than iOS 16.4 cannot read a file that has one.
const inSentences = (text: string) => text.replace(/([.!?])\s+/g, '$1\n').split(/\n+/);
const YEARS = new RegExp(`(^|[^\\p{L}\\p{N}])(\\d{1,2}|(?:${TENS.join('|')})(?:[- ](?:${UNITS.slice(0, 9).join('|')}))?|${UNITS.join('|')})\\)?\\s?\\+?[\\s-]*(?:years|year|yrs)(?![\\p{L}\\p{N}])`, 'giu');
function count(said: string): number {
  if (/\d/.test(said)) return Number(said);
  return said.toLowerCase().split(/[- ]/).reduce((sum, word) => sum + (TENS.includes(word) ? (TENS.indexOf(word) + 2) * 10 : UNITS.indexOf(word) + 1), 0);
}
/** "15 years of experience", "15 years' sales experience", "15 yrs exp". */
const AFTER = /^['’]?\s*(?:of\s+)?(?:(?!in\b|at\b|with\b)[\p{L}-]+\s+){0,3}(?:experience|exp)\b/iu;
/** "I have worked for over 15 years", "experience of 15 years". */
const BEFORE = /(?:\b(?:worked|working|taught|served)\b(?:\s+(?!with\b|under\b)[\p{L}-]+){0,6}\s+for|\bexperience(?:\s+of|\s*:))\s+(?:(?:over|about|almost|nearly|more than|at least|the (?:last|past))\s+)?$/iu;
/** Not about the member's own work. When in doubt it says nothing: a wrong warning would ask someone to change a true sentence. */
const ELSEWHERE = /\b(?:you|your|yours|company|companies|firm|bank|organi[sz]ation|business|employer|team|manager|director|colleagues?|father|mother|lived|living|married|studied|study|hop\w*|want\w*|wish\w*|not|never|without|require\w*|combined|he|she|his|her|their|they|who|which|that|experts?|mentors?|advert\w*|needs?|role|taught by|trained by|led by)\b|n['’]t\b|\b(?:at|with|for) (?:an?|the) [^,]*\bwith\b/iu;
/** In a letter, straight before the number: "I have", "I bring", or "With" at the start. */
const MINE = /(?:\bi(?:['’]ve|\s+(?:have|bring|offer|hold|gained))(?:\s+(?:got|gained|built|worked|been working|taught|served)\b.{0,40})?|^with|\bi am an? [^,]*\bwith|\bmy)\s+(?:(?:over|about|almost|nearly|more than|at least|for|the (?:last|past))\s+)*$/iu;

/** Whole years in which the listed jobs show work. Overlaps count once, and a job with no end is given the benefit of the doubt. */
export function yearsCovered(jobs: Pick<CvExperience, 'startYear' | 'endYear' | 'isCurrent'>[], thisYear: number): number {
  const worked = new Set<number>();
  for (const job of jobs) for (let year = job.startYear; year <= Math.min(job.isCurrent ? thisYear : job.endYear ?? thisYear, thisYear); year += 1) worked.add(year);
  return worked.size;
}

/** `letter`: a letter also speaks about the employer, so there it must be said as the writer's own. */
export function yearsClaims(text: string, letter = false): { quote: string; claimed: number }[] {
  return inSentences(text).filter((sentence) => !ELSEWHERE.test(sentence)).flatMap((sentence) => [...sentence.matchAll(YEARS)].flatMap((match) => {
    const start = match.index + match[1]!.length;
    const end = match.index + match[0].length;
    const after = sentence.slice(end, end + 60);
    const before = sentence.slice(Math.max(0, start - 80), start);
    return (AFTER.test(after) || BEFORE.test(before)) && (!letter || (MINE.test(before) && (!/^with\b/iu.test(sentence) || /,\s*i\b/iu.test(sentence)))) ? [{ quote: sentence.slice(start, end).trim(), claimed: count(match[2]!) }] : [];
  }));
}

const STUDY = /\b(?:degree|diploma|certificate|bachelor|master|masters|doctorate|phd|bsc|ba|msc|mba|qualif\w*|graduat\w*|studied|grade)\b/iu;
const plain = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const named = (item: CvEducation) => `${[item.qualification, item.fieldOfStudy].filter(Boolean).join(', ')} (${item.institution})`;

/** `letter` given: only what that letter says. Without it: the CV. */
export function checkRules(profile: { headline?: string | null; summary?: string | null; experience: CvExperience[]; education: CvEducation[] }, letter?: string, thisYear = new Date().getFullYear()): RuleFinding[] {
  const findings: RuleFinding[] = [];
  const text = letter ?? [profile.headline, profile.summary, ...profile.experience.map((job) => job.description)].filter(Boolean).join('\n');
  const covered = yearsCovered(profile.experience, thisYear);
  const [claim] = yearsClaims(text, letter !== undefined).filter(({ claimed }) => claimed > covered).sort((a, b) => b.claimed - a.claimed);
  if (claim) findings.push({ rule: 'years', ...claim, covered });
  // A school can also be the employer, so its name alone is not a claim.
  const sentences = (letter === undefined ? undefined : inSentences(letter))?.filter((sentence) => STUDY.test(sentence)).map((sentence) => ` ${plain(sentence)} `);
  const items = profile.education.filter((item) => !item.certificateSeenAt).filter((item) => !sentences || sentences.some((said) => said.includes(` ${plain(item.institution)} `) || plain([item.qualification, item.fieldOfStudy].filter(Boolean).join(' ')).split(' ').every((word) => said.includes(` ${word} `)))).map(named);
  if (items.length > 0) findings.push({ rule: 'proof', items });
  return findings;
}
