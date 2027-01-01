// WP-0704: a cover-letter first draft built only from the person's own profile
// and the job. Every sentence comes from the copy dictionary (§21); every fact
// comes from the inputs. No inference, no embellishment (invariant 9, AI-007).
import { t } from '@/copy';
import { asWork, inSentence, isAward, plainRole, studied, withArticle } from '@/lib/letterWords';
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
/** Different words for the same kind of work. */
const SAME: [RegExp, string][] = [[/\b(?:lectur|teach|tutor|instruct|train|mentor|facilitat|educat)\p{L}*/giu, 'teaching'], [/\b(?:account|bookkeep|book-keep|reconcil|ledger|financ)\p{L}*/giu, 'accounts'], [/\b(?:warehous|inventor|storekeep|stores?\b|stock)\p{L}*/giu, 'stores']];
const alike = (text: string) => SAME.reduce((all, [words, one]) => all.replace(words, one), text);
const roots = (text: string) => new Set((alike(text).toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((word) => !GENERAL.has(word)).map((word) => word.slice(0, 6)));

/** How much a past job has to do with the one applied for: shared words in its title count double. */
export function relevance(item: CvExperience, job: LetterJob): number {
  const wanted = roots([job.role, ...(job.skills ?? [])].join(' '));
  const shared = (text: string) => [...roots(text)].filter((root) => wanted.has(root)).length;
  return shared(item.title) * 2 + shared(item.description ?? '');
}

/** The jobs that fit best first. A job from long ago needs a clearer fit than a recent one; then the current, then the latest. */
function byFit(experience: CvExperience[], job: LetterJob, year: number): { item: CvExperience; fits: boolean }[] {
  const age = (item: CvExperience) => (item.isCurrent ? 1 : item.endYear && year - item.endYear > 4 ? -1 : 0);
  const score = (item: CvExperience) => { const fit = relevance(item, job); return fit ? fit + age(item) * 0.9 : 0; };
  return [...experience].sort((a, b) => score(b) - score(a) || Number(b.isCurrent) - Number(a.isCurrent) || b.startYear - a.startYear)
    .map((item) => ({ item, fits: relevance(item, job) > 0 }));
}

/** The achievement that has most to do with the job, or the first one. */
function bestLine(item: CvExperience, job: LetterJob): string | undefined {
  const wanted = roots([job.role, ...(job.skills ?? [])].join(' '));
  const score = (line: string) => [...roots(line)].filter((root) => wanted.has(root)).length;
  return bullets(item.description).map((line, i) => ({ line, i, n: score(line) })).sort((a, b) => b.n - a.n || a.i - b.i)[0]?.line;
}

function achievement(line: string, current: boolean): string {
  const work = asWork(line, current);
  if (!work) return /^(?:i|i'm|i’m|my|we|our)\b/i.test(line) ? ensureFullStop(line) : t('letter.d.achievement', { line: ensureFullStop(line) });
  if (work.kind === 'responsible') return t(current ? 'letter.d.responsible' : 'letter.d.responsible.past', { work: work.text });
  return t(work.kind === 'did' ? 'letter.d.did' : current ? 'letter.d.includes' : 'letter.d.included', { work: work.text });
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
function aboutMember(profile: LetterProfile, job: LetterJob, year: number): string[] {
  const paragraphs: string[] = [];
  const work: string[] = [];
  const [found, next] = byFit(profile.experience, job, year);
  if (found) {
    const lead = found.item;
    const facts = { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear };
    // Only what the profile says: a job with no end year is not assumed to be current.
    const intro = lead.isCurrent
      ? t('letter.d.experience.current', facts)
      : !lead.endYear
        ? t('letter.d.experience.started', facts)
        : lead.endYear === lead.startYear ? t('letter.d.experience.year', facts) : t('letter.d.experience.past', { ...facts, endYear: lead.endYear });
    // An example from unrelated work would take the first paragraph and help nobody.
    const example = found.fits || !job.role.trim() ? bestLine(lead, job) : undefined;
    const also = next?.fits && next.item.organisationName !== lead.organisationName
      ? t(next.item.isCurrent ? 'letter.d.also.current' : 'letter.d.also', { title: next.item.title, organisation: next.item.organisationName }) : '';
    work.push([intro, example && achievement(example, lead.isCurrent), also].filter(Boolean).join(' '));
  }

  const matched = withoutRepeats(matchedSkills(profile.skills, job.skills));
  const skills: string[] = [];
  if (matched.length) {
    skills.push(t('letter.d.skills.matched', { skills: joinList(matched.slice(0, 5).map(inSentence)) }));
  } else if (profile.skills.length) {
    skills.push(t('letter.d.skills.general', { skills: joinList(withoutRepeats(profile.skills).slice(0, 5).map(inSentence)) }));
  }

  const education = profile.education[0];
  const studies: string[] = [];
  if (education) {
    const { fieldOfStudy: field, qualification: name, institution, endYear } = education;
    const qualification = studied(name, field);
    // This year's studies may or may not be over, so they get the neutral sentence.
    if (endYear && endYear > year) studies.push(t('letter.d.education.now', { qualification: isAward(name) ? withArticle(qualification) : qualification, institution }));
    else if (endYear && endYear < year && isAward(name)) studies.push(t('letter.d.education.held', { qualification: withArticle(qualification), institution }));
    else studies.push(t('letter.d.education', { qualification, institution }));
  }
  // What fits the job comes first: related work, or else the skills. Skills and studies share a paragraph.
  if (found?.fits) paragraphs.push(...work, [...skills, ...studies].join(' '));
  else paragraphs.push(...skills, ...work, ...studies);
  return paragraphs.filter(Boolean);
}

const GREETING = /^(?:dear|hello|hi|greetings|good (?:day|morning|afternoon)|to whom it may concern)\b/i;
const ENDING = /^(?:yours\b.{0,20}|(?:(?:kind|best|warm)(?:est)?\s+)?regards|sincerely|respectfully|thank you|thanks)[,.!]?$/i;

/** Whether the member seems to have typed a greeting or an ending. Levav only tells them: it never takes their words out. */
export function hasOwnGreetingOrEnding(text: string): boolean {
  const lines = text.trim().split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return GREETING.test(lines[0] ?? '') || lines.slice(-6).some((line) => ENDING.test(line));
}

/** What a member who has not written one yet starts from: their own profile, with no job in it. */
export function mainLetterStart(profile: LetterProfile): string {
  return aboutMember(profile, { role: '', employer: '' }, new Date().getFullYear()).join('\n\n');
}

/** The longest letter Levav can send. */
export const LETTER_MAX = 4000;

export function draftCoverLetter(profile: LetterProfile, job: LetterJob, date = new Date()): string {
  const header = [profile.name, profile.location, profile.phone, profile.email].filter(Boolean).join('\n');
  const dated = new Intl.DateTimeFormat('en-ZM', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  const employer = job.employer.trim();
  const role = plainRole(job.role);

  const paragraphs: string[] = [];
  paragraphs.push(t('letter.d.open', { role, employer }));

  let added = '';
  const main = (profile.mainLetter ?? '').replace(/\r\n?/g, '\n').trim();
  if (main) {
    paragraphs.push(main);
    // Only the job's skills that the member has and has not already written about.
    const said = norm(main);
    const extra = withoutRepeats(matchedSkills(profile.skills, job.skills)).filter((skill) => !said.includes(norm(skill)));
    if (extra.length) added = t('letter.d.skills.matched', { skills: joinList(extra.slice(0, 5).map(inSentence)) });
  } else {
    paragraphs.push(...aboutMember(profile, { ...job, role }, date.getFullYear()));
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
