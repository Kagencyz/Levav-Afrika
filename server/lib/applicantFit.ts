// Role fit for an employer's applicant list: how many of the job's required
// skills an applicant's submitted profile lists. It is a plain, explainable
// comparison and never a score. Readiness (WRI) is never an input, and it is
// never shown to employers before entitlement exists (PDR-0023, WRI-002).
import { normaliseTerm } from './matching.js';

export interface SkillFit {
  /** Distinct required skills, as the job wrote them. */
  required: string[];
  /** Required skills the applicant's profile also lists, as the job wrote them. */
  matched: string[];
  /** Required skills the profile does not list. */
  missing: string[];
}

/** Returns null when there is nothing to compare: the job lists no skills, or the applicant gave no profile. */
export function skillFit(requiredSkills: readonly string[], applicantSkills: readonly string[] | null | undefined): SkillFit | null {
  if (!applicantSkills) return null;
  const required = new Map<string, string>();
  for (const skill of requiredSkills) {
    const key = normaliseTerm(skill);
    if (key && !required.has(key)) required.set(key, skill.trim());
  }
  if (required.size === 0) return null;
  const offered = new Set(applicantSkills.map(normaliseTerm).filter(Boolean));
  const matched: string[] = [];
  const missing: string[] = [];
  for (const [key, label] of required) (offered.has(key) ? matched : missing).push(label);
  return { required: [...required.values()], matched, missing };
}
