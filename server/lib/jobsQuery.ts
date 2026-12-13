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

/** Columns for a job card; select from jobs left-joined to organizations. */
export const cardColumns = {
  id: jobs.id,
  title: jobs.title,
  employerName: jobs.employerName,
  source: jobs.source,
  sourceName: jobs.sourceName,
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
