// WP-0704: a cover-letter first draft built only from the person's own profile
// and the job. Every sentence comes from the copy dictionary (§21); every fact
// comes from the inputs. No inference, no embellishment (invariant 9, AI-007).
import { t } from '@/copy';
import { bullets, type CvExperience, type CvEducation } from '@/components/cv/CvDocument';

export interface LetterProfile {
  name: string;
  phone?: string | null;
  email?: string | null;
  location?: string | null;
  skills: string[];
  availability?: string | null;
  experience: CvExperience[];
  education: CvEducation[];
  /** Written once by the member (PDR-0056). It replaces the paragraphs drafted from the profile. */
  mainLetter?: string | null;
}

export interface LetterJob {
  role: string;
  employer: string;
  skills?: string[];
}

const norm = (value: string) => value.trim().toLowerCase();

/** Skills the job lists that are also on the profile, in the profile's own spelling. */
export function matchedSkills(profileSkills: string[], jobSkills: string[] = []): string[] {
  const wanted = new Set(jobSkills.map(norm));
  return profileSkills.filter((skill) => wanted.has(norm(skill)));
}

export function joinList(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} ${t('letter.and')} ${items[items.length - 1]}`;
}

/** Words too general to show that two jobs are alike. */
const GENERAL = new Set('and the for with from into over under officer assistant senior junior lead head manager team work working staff member general other office company limited zambia lusaka new people experience skills'.split(' '));
const roots = (text: string) => new Set((text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((word) => !GENERAL.has(word)).map((word) => word.slice(0, 6)));

/** How much a past job has to do with the one applied for: shared words in its title count double. */
export function relevance(item: CvExperience, job: LetterJob): number {
  const wanted = roots([job.role, ...(job.skills ?? [])].join(' '));
  const shared = (text: string) => [...roots(text)].filter((root) => wanted.has(root)).length;
  return shared(item.title) * 2 + shared(item.description ?? '');
}

/** The job that fits best, then the current one, then the most recent. */
function leadExperience(experience: CvExperience[], job: LetterJob): { item: CvExperience; fits: boolean } | undefined {
  const [item] = [...experience].sort((a, b) => relevance(b, job) - relevance(a, job) || Number(b.isCurrent) - Number(a.isCurrent) || b.startYear - a.startYear);
  return item && { item, fits: relevance(item, job) > 0 };
}

/** The achievement that has most to do with the job, or the first one. */
function bestLine(item: CvExperience, job: LetterJob): string | undefined {
  const wanted = roots([job.role, ...(job.skills ?? [])].join(' '));
  const score = (line: string) => [...roots(line)].filter((root) => wanted.has(root)).length;
  return bullets(item.description).map((line, i) => ({ line, i, n: score(line) })).sort((a, b) => b.n - a.n || a.i - b.i)[0]?.line;
}

/** "Full stack" says nothing beside "Full stack developer". */
export function withoutRepeats(skills: string[]): string[] {
  const plain = skills.map((skill) => ` ${norm(skill)} `);
  return skills.filter((_, i) => !plain.some((other, j) => i !== j && (other === plain[i] ? j < i : other.includes(plain[i]!))));
}

function ensureFullStop(line: string) {
  return /[.!?]$/.test(line) ? line : `${line}.`;
}

/** The member's work, skills and studies, drafted from their profile, with what fits the job first. */
function aboutMember(profile: LetterProfile, job: LetterJob): string[] {
  const paragraphs: string[] = [];
  const work: string[] = [];
  const found = leadExperience(profile.experience, job);
  if (found) {
    const lead = found.item;
    // Only what the profile says: a job with no end year is not assumed to be current.
    const intro = lead.isCurrent
      ? t('letter.d.experience.current', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear })
      : !lead.endYear
        ? t('letter.d.experience.started', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear })
        : t('letter.d.experience.past', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear, endYear: lead.endYear });
    // An example from unrelated work would take the first paragraph and help nobody.
    const example = found.fits || !job.role.trim() ? bestLine(lead, job) : undefined;
    work.push(example ? `${intro} ${t('letter.d.achievement', { line: ensureFullStop(example) })}` : intro);
  }

  const matched = withoutRepeats(matchedSkills(profile.skills, job.skills));
  const skills: string[] = [];
  if (matched.length) {
    skills.push(t('letter.d.skills.matched', { skills: joinList(matched.slice(0, 5)) }));
  } else if (profile.skills.length) {
    skills.push(t('letter.d.skills.general', { skills: joinList(withoutRepeats(profile.skills).slice(0, 5)) }));
  }
  // What fits the job comes first: related work, or else the skills.
  paragraphs.push(...(found?.fits ? [...work, ...skills] : [...skills, ...work]));

  const education = profile.education[0];
  if (education) {
    const qualification = education.fieldOfStudy ? `${education.qualification}, ${education.fieldOfStudy}` : education.qualification;
    paragraphs.push(t('letter.d.education', { qualification, institution: education.institution }));
  }
  return paragraphs;
}

const GREETING = /^(?:dear\s+(?:(?:mr|mrs|ms|dr|prof)\.?\s+)?[^,.:;!?]{1,60}[,:]|dear(?:\s+[^\s,.:;!?]+){1,3}|to whom it may concern[,.:]?|(?:good (?:day|morning|afternoon)|greetings|hello|hi)(?:\s+[^\s,.:;!?]+){0,3}[,.!:]?)$/i;
const ENDING = /^(?:yours\s+(?:faithfully|sincerely|truly)|(?:(?:kind|best|warm)(?:est)?\s+)?regards|sincerely|respectfully|thank you|thanks)[,.!]?$/i;

/**
 * Only the part about the member: Levav writes the greeting and the ending for each job. A line goes only
 * when it is nothing but a greeting, or an ending with at most a short signature under it, so no sentence is lost.
 */
export function mainLetterBody(text: string): string {
  let lines = text.replace(/\r\n?/g, '\n').trim().split('\n');
  if (GREETING.test(lines[0]!.trim())) lines = lines.slice(1);
  const end = lines.findIndex((line, i) => ENDING.test(line.trim()) && lines.slice(i + 1).filter((next) => next.trim()).every((next, n) => n < 6 && next.trim().length <= 60 && !/[.!?]$/.test(next.trim())));
  return (end >= 0 ? lines.slice(0, end) : lines).join('\n').trim();
}

/** What a member who has not written one yet starts from: their own profile, with no job in it. */
export function mainLetterStart(profile: LetterProfile): string {
  return aboutMember(profile, { role: '', employer: '' }).join('\n\n');
}

/** The longest letter Levav can send. */
export const LETTER_MAX = 4000;

export function draftCoverLetter(profile: LetterProfile, job: LetterJob, date = new Date()): string {
  const header = [profile.name, profile.location, profile.phone, profile.email].filter(Boolean).join('\n');
  const dated = new Intl.DateTimeFormat('en-ZM', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  const employer = job.employer.trim();
  const role = job.role.trim();

  const paragraphs: string[] = [];
  paragraphs.push(t('letter.d.open', { role, employer }));

  let added = '';
  const main = profile.mainLetter ? mainLetterBody(profile.mainLetter) : '';
  if (main) {
    paragraphs.push(main);
    // Only the job's skills that the member has and has not already written about.
    const said = norm(main);
    const extra = withoutRepeats(matchedSkills(profile.skills, job.skills)).filter((skill) => !said.includes(norm(skill)));
    if (extra.length) added = t('letter.d.skills.matched', { skills: joinList(extra.slice(0, 5)) });
  } else {
    paragraphs.push(...aboutMember(profile, job));
  }

  const closing: string[] = [];
  if (profile.availability === 'now') closing.push(t('letter.d.availability.now'));
  if (profile.availability === 'within_month') closing.push(t('letter.d.availability.within_month'));
  if (profile.email) {
    closing.push(profile.phone
      ? t('letter.d.close', { phone: profile.phone, email: profile.email })
      : t('letter.d.close.email', { email: profile.email }));
  }
  if (closing.length) paragraphs.push(closing.join(' '));

  const greeting = employer ? t('letter.d.greeting.org', { employer }) : t('letter.d.greeting');
  const whole = (extra: string) => [header, dated, greeting, ...paragraphs.slice(0, 2), extra, ...paragraphs.slice(2), `${t('letter.d.signoff')}\n${profile.name}`]
    .filter(Boolean)
    .join('\n\n');
  // The member's own words come first: the added sentence goes when there is no room for it.
  const full = whole(added);
  return added && full.length > LETTER_MAX ? whole('') : full;
}
