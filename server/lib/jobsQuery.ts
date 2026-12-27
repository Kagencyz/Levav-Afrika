// Shared job queries: what makes a listing public, and the columns a job card shows.
import { and, eq, gt, isNull, or, sql, type SQL } from 'drizzle-orm';
import { jobs, organizations } from '../../db/schema.js';

/** Conditions every publicly visible listing satisfies. */
export function publiclyVisible(now: Date): SQL {
  return and(
    eq(jobs.status, 'open'),
    gt(jobs.expiresAt, now),
    // closes_at is the end of the closing day (JobForm sends 23:59:59 local), so it is compared as is.
    or(isNull(jobs.closesAt), gt(jobs.closesAt, now)),
  ) as SQL;
}

/** Sites that repeat other people's adverts. Applying there is not applying on the employer's own site, so the button must not say so. */
const JOB_BOARDS = ['gozambiajobs.com', 'jobsearchzm.com', 'jobzambia.com', 'jobwebzambia.com', 'greatzambiajobs.com', 'zambiajob.com', 'unjobs.org'];
export function onJobBoard(url: string | null): boolean {
  try {
    const host = new URL(url ?? '').hostname.toLowerCase();
    return JOB_BOARDS.some((board) => host === board || host.endsWith(`.${board}`));
  } catch { return false; }
}

/** Columns for a job card, never where Levav found it (PDR-0055); select from jobs left-joined to organizations. */
export const cardColumns = {
  id: jobs.id,
  title: jobs.title,
  employerName: jobs.employerName,
  source: jobs.source,
  category: jobs.category,
  employmentType: jobs.employmentType,
  workMode: jobs.workMode,
  seniority: jobs.seniority,
  province: jobs.province,
  city: jobs.city,
  country: jobs.country,
  salaryMin: jobs.salaryMin,
  salaryMax: jobs.salaryMax,
  salaryCurrency: jobs.salaryCurrency,
  salaryPeriod: jobs.salaryPeriod,
  applyMethod: jobs.applyMethod,
  skills: jobs.skills,
  publishedAt: jobs.publishedAt,
  closesAt: jobs.closesAt,
  featuredUntil: jobs.featuredUntil,
  employerVerified: sql<boolean>`coalesce(${organizations.verificationStatus} = 'verified', false)`,
};
