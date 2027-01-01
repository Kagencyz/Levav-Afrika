// PDR-0031: "Your matches". An explainable match between a member's own
// profile and an open job. Every match carries the reasons it appears and the
// things worth knowing; the ranking weight is internal and never shown, so no
// single opaque score stands for the decision (EMP-003, JOB-001).
// Inputs are only what the member entered and confirmed (role, skills,
// experience titles, level, province) and what the job states. WRI, social
// activity and protected characteristics are never inputs (WRI-002, FEED-008).
import { JOB_CATEGORIES, type JobCategory } from './jobsCatalog.js';

export const SENIORITY_ORDER = ['entry', 'mid', 'senior', 'lead', 'executive'] as const;
export type Seniority = (typeof SENIORITY_ORDER)[number];

/**
 * Coarse link from a job's category to career families, used only when the job
 * has no role. Categories with no clear family (administration, customer
 * service, security, skilled trades, other) map to none rather than a guess.
 */
export const CATEGORY_FAMILIES: Record<JobCategory, readonly string[]> = {
  'accounting-finance': ['finance-accounting'],
  administration: [],
  agriculture: ['agriculture'],
  'construction-engineering': ['construction-built-environment'],
  'customer-service': [],
  education: ['education'],
  healthcare: ['health'],
  'hospitality-tourism': ['hospitality-tourism'],
  ict: ['technology'],
  legal: ['professional-services'],
  'logistics-transport': ['logistics-supply-chain'],
  manufacturing: ['manufacturing'],
  'marketing-communications': ['creative-media'],
  'mining-energy': ['mining-extractives', 'energy-utilities'],
  'ngo-development': ['social-community'],
  sales: ['trade-retail'],
  security: [],
  'skilled-trades': [],
  other: [],
};

export interface MatchProfile {
  roleId: string | null;
  roleName: string | null;
  familySlug: string | null;
  familyName: string | null;
  seniority: Seniority | null;
  province: string | null;
  skills: string[];
  /** Experience entries, each with the role its title resolves to, if any. */
  experience: { title: string; roleId: string | null }[];
}

export interface MatchJob {
  /** The job's own role, or the role its title resolves to. */
  roleId: string | null;
  familySlugs: string[];
  category: string;
  title: string;
  seniority: Seniority;
  province: string | null;
  city: string | null;
  workMode: 'on_site' | 'hybrid' | 'remote';
  skills: string[];
}

export type MatchReason =
  | { kind: 'role'; role: string }
  | { kind: 'field'; field: string }
  | { kind: 'experience'; title: string }
  | { kind: 'skills'; skills: string[] }
  | { kind: 'level'; level: Seniority }
  | { kind: 'place'; province: string }
  | { kind: 'remote' }
  /** PDR-0071: words in the member's profile that answer words in the advert. Both are quotes. */
  | { kind: 'read'; fit: 'strong' | 'possible'; cv: string; job: string };

export type MatchNote =
  | { kind: 'missingSkills'; skills: string[] }
  | { kind: 'level'; level: Seniority }
  | { kind: 'elsewhere'; place: string }
  | { kind: 'check'; words: string };

export interface Match {
  reasons: MatchReason[];
  notes: MatchNote[];
  /** Internal ordering only. Never sent to the browser. */
  weight: number;
}

const MAX_LISTED_SKILLS = 6;

/** Same normalisation as career titles: case, accents' width forms, punctuation and spacing. */
export function normaliseTerm(value: string): string {
  return value
    .normalize('NFKC')
    .toLocaleLowerCase('en')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function familiesForCategory(category: string): string[] {
  return (JOB_CATEGORIES as readonly string[]).includes(category) ? [...CATEGORY_FAMILIES[category as JobCategory]] : [];
}

/** Level and place: worth knowing about any match, and never the reason for one. */
function surroundings(profile: Pick<MatchProfile, 'seniority' | 'province'>, job: Pick<MatchJob, 'seniority' | 'workMode' | 'province' | 'city'>): Match {
  const reasons: MatchReason[] = [];
  const notes: MatchNote[] = [];
  let weight = 0;
  if (profile.seniority) {
    const gap = Math.abs(SENIORITY_ORDER.indexOf(job.seniority) - SENIORITY_ORDER.indexOf(profile.seniority));
    if (gap === 0) {
      reasons.push({ kind: 'level', level: job.seniority });
      weight += 1;
    } else if (gap >= 2) {
      notes.push({ kind: 'level', level: job.seniority });
      weight -= 2;
    }
  }

  if (job.workMode === 'remote') {
    reasons.push({ kind: 'remote' });
    weight += 1;
  } else if (profile.province && job.province && job.province === profile.province) {
    reasons.push({ kind: 'place', province: job.province });
    weight += 1;
  } else if (job.province || job.city) {
    // "Lusaka, Lusaka" says the same place twice: name a city only when it differs from the province.
    const city = job.city && job.province && job.city.trim().toLowerCase() === job.province.trim().toLowerCase() ? null : job.city;
    notes.push({ kind: 'elsewhere', place: [city, job.province].filter(Boolean).join(', ') });
  }
  return { reasons, notes, weight };
}

/** A job AI picked, explained by the quotes it rests on. Strong fits come before possible ones, whatever else is true. */
export function readMatch(profile: Pick<MatchProfile, 'seniority' | 'province'>, job: Pick<MatchJob, 'seniority' | 'workMode' | 'province' | 'city'>, reading: { fit: 'strong' | 'possible'; cv: string; job: string; check: string | null }): Match {
  const around = surroundings(profile, job);
  return {
    reasons: [{ kind: 'read', fit: reading.fit, cv: reading.cv, job: reading.job }, ...around.reasons],
    notes: [...(reading.check ? [{ kind: 'check' as const, words: reading.check }] : []), ...around.notes],
    weight: (reading.fit === 'strong' ? 200 : 100) + around.weight,
  };
}

/**
 * Explains how a job fits a profile, or returns null when nothing about the job
 * connects to the profile (no shared role, field, experience or skill).
 * Place and level alone never make a match: they only order and annotate.
 */
export function matchJob(profile: MatchProfile, job: MatchJob): Match | null {
  const reasons: MatchReason[] = [];
  const notes: MatchNote[] = [];
  let weight = 0;

  const sameRole = Boolean(profile.roleId && job.roleId && profile.roleId === job.roleId);
  const sameField = !sameRole && Boolean(profile.familySlug && job.familySlugs.includes(profile.familySlug));
  if (sameRole && profile.roleName) {
    reasons.push({ kind: 'role', role: profile.roleName });
    weight += 6;
  } else if (sameField && profile.familyName) {
    reasons.push({ kind: 'field', field: profile.familyName });
    weight += 3;
  }

  const jobTitle = normaliseTerm(job.title);
  const worked = profile.experience.find((entry) =>
    (job.roleId && entry.roleId === job.roleId) || (normaliseTerm(entry.title) !== '' && normaliseTerm(entry.title) === jobTitle));
  if (worked) {
    reasons.push({ kind: 'experience', title: worked.title });
    weight += 3;
  }

  const mine = new Set(profile.skills.map(normaliseTerm).filter(Boolean));
  const seen = new Set<string>();
  const matched: string[] = [];
  const missing: string[] = [];
  for (const skill of job.skills) {
    const key = normaliseTerm(skill);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    (mine.has(key) ? matched : missing).push(skill.trim());
  }
  if (matched.length > 0) {
    reasons.push({ kind: 'skills', skills: matched.slice(0, MAX_LISTED_SKILLS) });
    weight += Math.min(matched.length, 4) * 1.5;
  }

  if (!sameRole && !sameField && !worked && matched.length === 0) return null;

  const around = surroundings(profile, job);
  reasons.push(...around.reasons);
  notes.push(...around.notes);
  weight += around.weight;

  if (missing.length > 0) notes.unshift({ kind: 'missingSkills', skills: missing.slice(0, MAX_LISTED_SKILLS) });

  return { reasons, notes, weight };
}

/** The key career titles and role aliases are stored under (same rule as taxonomy.normalizeCareerTitle). */
export function titleKey(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

/**
 * The role a member's own experience title IS: only an exact match to a role name
 * or alias ("Accountant", "Bursar"). Never a guess from part of the title, so
 * "Assistant to the Accountant" stays as the member wrote it (PDR-0016).
 */
export function roleForOwnTitle(title: string, names: { normalized: string; roleId: string }[]): string | null {
  const key = titleKey(title);
  if (!key) return null;
  return names.find((name) => name.normalized === key)?.roleId ?? null;
}

/**
 * The role a job title names: the longest role name or alias found in it as whole
 * words ("Senior Accountant – Lusaka" finds "accountant"). This interprets the job,
 * never the member, so it is shown as a reason only when it equals the member's own role.
 */
export function roleFromTitle(title: string, names: { normalized: string; roleId: string }[]): string | null {
  const padded = ` ${titleKey(title)} `;
  let best: { normalized: string; roleId: string } | null = null;
  for (const alias of names) {
    if (alias.normalized.length < 3) continue;
    if (!padded.includes(` ${alias.normalized} `)) continue;
    if (!best || alias.normalized.length > best.normalized.length) best = alias;
  }
  return best?.roleId ?? null;
}
