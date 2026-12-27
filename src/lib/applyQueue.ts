// "Apply to your matches": which jobs are still to do, and how a letter reaches an employer.
// Nothing is ever sent without the member pressing send themselves.
import type { LetterProfile } from '@/lib/coverLetter';

/** Enough for one sitting, and few enough that every letter gets read before it goes. */
export const APPLY_SESSION_LIMIT = 10;
export const APPLY_PRESELECTED = 5;

export type TrackedStage = 'saved' | 'applied' | 'interviewing' | 'offer' | 'closed';

/** Matches the member has not applied for yet, in match order. A saved job is still to do. */
export function stillToApply<M extends { job: { id: string } }>(matches: M[], tracked: { jobId: string; stage: string }[]): M[] {
  const done = new Set(tracked.filter((row) => row.stage !== 'saved').map((row) => row.jobId));
  return matches.filter((match) => !done.has(match.job.id));
}

/** Jobs that take applications inside Levav wait for a vetted profile; the rest are open to every member (PDR-0043). */
export const openToMember = <M extends { job: { applyMethod: string } }>(matches: M[], vetted: boolean): M[] =>
  (vetted ? matches : matches.filter((match) => match.job.applyMethod !== 'levav'));

/** The session's list without anything already past "saved", so an old link can never move a job backwards. */
export const stillInQueue = (ids: string[], tracked: { jobId: string; stage: string }[]): string[] =>
  stillToApply(ids.map((id) => ({ job: { id } })), tracked).map((item) => item.job.id);

export const isJobId = (value: string): boolean => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** Job ids carried in the address, so a phone that reloads the page loses nothing. */
export const idsFromParam = (value: string | null): string[] =>
  [...new Set((value ?? '').split(',').filter(isJobId))].slice(0, APPLY_SESSION_LIMIT);

/** Opens the member's own email app with the letter written. They attach their CV and send it. */
export const emailLink = (to: string, subject: string, body: string): string =>
  `mailto:${encodeURIComponent(to).replace(/%40/g, '@')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, '\r\n'))}`;

interface OwnProfile extends Pick<LetterProfile, 'name' | 'experience' | 'education' | 'phone'> {
  town?: string | null;
  province?: string | null;
  skills?: string[] | null;
  availability?: string | null;
  mainLetter?: string | null;
}

export const letterProfileFrom = (own: OwnProfile, email: string | null | undefined): LetterProfile => ({
  name: own.name,
  phone: own.phone,
  email: email ?? null,
  location: [...new Set([own.town, own.province].filter(Boolean))].join(', ') || null,
  skills: own.skills ?? [],
  availability: own.availability,
  mainLetter: own.mainLetter ?? null,
  experience: own.experience,
  education: own.education,
});

/** Refusals that will be the same for every other job in the list, so sending stops there. */
const STOPS_ALL = ['SEND_DAY_LIMIT', 'SEND_BUSY', 'SEND_UNAVAILABLE', 'VETTING_REQUIRED', 'AGE_CONFIRMATION_REQUIRED', 'UNAUTHORIZED'];
export const stopsAll = (code: string): boolean => STOPS_ALL.includes(code);

/** Letters being edited, kept for this tab only, so a phone that reloads the page loses nothing. Named by member, for shared phones. */
export interface KeptLetter { subject: string; letter: string }
const keptKey = (userId: string, jobId: string) => `levav.letter.${userId}.${jobId}`;
export const keptLetters = {
  read(userId: string, jobId: string): KeptLetter | null {
    try {
      const kept = JSON.parse(sessionStorage.getItem(keptKey(userId, jobId)) ?? 'null') as KeptLetter | null;
      return kept && typeof kept.subject === 'string' && typeof kept.letter === 'string' ? kept : null;
    } catch { return null; }
  },
  write(userId: string, jobId: string, value: KeptLetter) { try { sessionStorage.setItem(keptKey(userId, jobId), JSON.stringify(value)); } catch { /* storage is off: the letter lasts while the page is open */ } },
  /** On sign-out: the next person on a shared phone must not find them. */
  clearAll() { try { Object.keys(sessionStorage).filter((key) => key.startsWith('levav.letter.')).forEach((key) => sessionStorage.removeItem(key)); } catch { /* as above */ } },
  clear(userId: string, jobId: string) { try { sessionStorage.removeItem(keptKey(userId, jobId)); } catch { /* as above */ } },
};
