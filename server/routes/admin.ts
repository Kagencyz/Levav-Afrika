// Admin overview: one read-only snapshot of what is happening across Levav,
// for the admin desk. Counts of real rows only (invariant 9). Each count uses the
// same filter as the screen it summarises: "open" jobs match publiclyVisible()
// in jobs.ts, employers match adminOrganizationQueue (not archived), accounts
// exclude soft-deleted users. AI cost is the estimate recorded in ai_usage.
import { sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { adminProcedure, router } from '../trpc.js';

type Row = Record<string, string | number | null>;
const n = (value: unknown) => Number(value ?? 0);

export const adminRouter = router({
  overview: adminProcedure.query(async () => {
    const result = await db.execute(sql`
      select
        (select count(*) from users where deleted_at is null) as users_total,
        (select count(*) from users where deleted_at is null and created_at >= now() - interval '7 days') as users_week,
        (select count(*) from talents where vetting_status = 'draft') as talents_draft,
        (select count(*) from talents where vetting_status = 'pending') as talents_pending,
        (select count(*) from talents where vetting_status = 'vetted') as talents_vetted,
        (select count(*) from talents where vetting_status = 'rejected') as talents_rejected,
        (select count(*) from organizations where archived_at is null and verification_status in ('pending', 'in_review')) as orgs_waiting,
        (select count(*) from organizations where archived_at is null and verification_status = 'verified') as orgs_verified,
        (select count(*) from jobs where status = 'open' and expires_at > now() and (closes_at is null or closes_at > now())) as jobs_open,
        (select count(*) from jobs where status = 'pending_review') as jobs_pending,
        (select count(*) from job_drafts where status = 'pending') as adverts_pending,
        (select count(*) from job_applications) as applications_total,
        (select count(*) from job_applications where created_at >= now() - interval '7 days') as applications_week,
        (select count(*) from contact_requests where status = 'pending') as contact_pending,
        (select count(*) from contact_requests where status = 'accepted') as contact_accepted,
        (select count(*) from ai_usage where feature = 'cv_import' and outcome = 'started' and created_at >= now() - interval '30 days') as ai_reads_month,
        (select count(*) from ai_usage where feature in ('job_check', 'job_read') and outcome = 'started' and created_at >= now() - interval '30 days') as ai_scout_month,
        (select coalesce(sum(cost_micro_usd), 0) from ai_usage where created_at >= now() - interval '30 days') as ai_cost_month,
        (select coalesce(sum(cost_micro_usd), 0) from ai_usage) as ai_cost_total
    `);
    const row = ((result as unknown as { rows?: Row[] }).rows ?? (result as unknown as Row[]))[0] ?? {};
    return {
      generatedAt: new Date().toISOString(),
      users: { total: n(row.users_total), lastWeek: n(row.users_week) },
      talent: {
        draft: n(row.talents_draft),
        waiting: n(row.talents_pending),
        vetted: n(row.talents_vetted),
        rejected: n(row.talents_rejected),
      },
      organisations: { waiting: n(row.orgs_waiting), verified: n(row.orgs_verified) },
      jobs: { open: n(row.jobs_open), waiting: n(row.jobs_pending), adverts: n(row.adverts_pending) },
      applications: { total: n(row.applications_total), lastWeek: n(row.applications_week) },
      contactRequests: { waiting: n(row.contact_pending), accepted: n(row.contact_accepted) },
      ai: {
        readsLast30Days: n(row.ai_reads_month),
        scoutLast30Days: n(row.ai_scout_month),
        costLast30DaysUsd: n(row.ai_cost_month) / 1_000_000,
        costAllTimeUsd: n(row.ai_cost_total) / 1_000_000,
      },
    };
  }),
});
