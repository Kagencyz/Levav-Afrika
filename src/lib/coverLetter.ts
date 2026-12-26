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

/** The most relevant job: current first, then the most recent start. */
function leadExperience(experience: CvExperience[]): CvExperience | undefined {
  return [...experience].sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent) || b.startYear - a.startYear)[0];
}

function ensureFullStop(line: string) {
  return /[.!?]$/.test(line) ? line : `${line}.`;
}

export function draftCoverLetter(profile: LetterProfile, job: LetterJob, date = new Date()): string {
  const header = [profile.name, profile.location, profile.phone, profile.email].filter(Boolean).join('\n');
  const dated = new Intl.DateTimeFormat('en-ZM', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
  const employer = job.employer.trim();
  const role = job.role.trim();

  const paragraphs: string[] = [];
  paragraphs.push(t('letter.d.open', { role, employer }));

  const lead = leadExperience(profile.experience);
  if (lead) {
    // Only what the profile says: a job with no end year is not assumed to be current.
    const intro = lead.isCurrent
      ? t('letter.d.experience.current', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear })
      : !lead.endYear
        ? t('letter.d.experience.started', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear })
        : t('letter.d.experience.past', { title: lead.title, organisation: lead.organisationName, startYear: lead.startYear, endYear: lead.endYear });
    const example = bullets(lead.description)[0];
    paragraphs.push(example ? `${intro} ${t('letter.d.achievement', { line: ensureFullStop(example) })}` : intro);
  }

  const matched = matchedSkills(profile.skills, job.skills);
  if (matched.length) {
    paragraphs.push(t('letter.d.skills.matched', { skills: joinList(matched.slice(0, 5)) }));
  } else if (profile.skills.length) {
    paragraphs.push(t('letter.d.skills.general', { skills: joinList(profile.skills.slice(0, 5)) }));
  }

  const education = profile.education[0];
  if (education) {
    const qualification = education.fieldOfStudy ? `${education.qualification}, ${education.fieldOfStudy}` : education.qualification;
    paragraphs.push(t('letter.d.education', { qualification, institution: education.institution }));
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
  return [header, dated, greeting, ...paragraphs, `${t('letter.d.signoff')}\n${profile.name}`]
    .filter(Boolean)
    .join('\n\n');
}
