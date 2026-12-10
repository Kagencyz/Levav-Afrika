/**
 * PDR-0025 workspace summary against a real, fully migrated Postgres as the
 * restricted `levav_app` role. Every figure on the dashboard is a count of
 * the caller's own rows; another member's activity never leaks in.
 *
 * Runs only when JOBS_IT_DATABASE_URL and JOBS_IT_ADMIN_URL are set
 * (scripts/jobs-db-test.sh).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const appUrl = process.env.JOBS_IT_DATABASE_URL;
const adminUrl = process.env.JOBS_IT_ADMIN_URL;
const enabled = Boolean(appUrl && adminUrl);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { dashboardRouter } from './dashboard.js';

interface Person { userId: string; email: string; accessLevel: 'standard' }

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;

async function createPerson(key: string): Promise<Person> {
  const email = `${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ name: `Test ${key}` })],
  );
  return { userId: rows[0]!.id, email, accessLevel: 'standard' };
}

async function createJob(postedBy: string, title: string) {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category,
       employment_type, work_mode, seniority, apply_method, source_name, source_url, status, expires_at, published_at, apply_url)
     values ('curated', $1, 'Kafue Agro Ltd', $2, 'A real vacancy description for testing.', 'Agriculture',
       'full_time', 'on_site', 'mid', 'external_url', 'Test source', 'https://example.com/job', 'open',
       now() + interval '30 days', now(), 'https://example.com/apply')
     returning id`,
    [postedBy, title],
  );
  return rows[0]!.id;
}

async function apply(jobId: string, person: Person, status: string) {
  await admin!.query(
    `insert into public.job_applications (job_id, user_id, applicant_name, applicant_email, applicant_phone, cover_note, status)
     values ($1, $2, 'Test', $3, '+260 977 000000', 'A cover note long enough to be real.', $4)`,
    [jobId, person.userId, person.email, status],
  );
}

const summaryFor = (person: Person) => dashboardRouter.createCaller({ user: person, session: {} }).summary();

describe.runIf(enabled)('dashboard.summary against Postgres as levav_app', () => {
  let member: Person;
  let other: Person;

  beforeAll(async () => {
    member = await createPerson('member');
    other = await createPerson('other');
    const curator = await createPerson('curator');
    const jobs = await Promise.all(['Stores Clerk', 'Driver', 'Accounts Assistant'].map((title) => createJob(curator.userId, title)));

    // Member: three applications, one of them finished; two tracked jobs, one archived.
    await apply(jobs[0]!, member, 'submitted');
    await apply(jobs[1]!, member, 'shortlisted');
    await apply(jobs[2]!, member, 'not_selected');
    await admin!.query(`insert into public.job_tracker (user_id, job_id) values ($1, $2), ($1, $3)`, [member.userId, jobs[0], jobs[1]]);
    await admin!.query(`update public.job_tracker set archived_at = now() where user_id = $1 and job_id = $2`, [member.userId, jobs[1]]);

    // Member's talent profile with one pending and one answered contact request.
    const { rows: talentRows } = await admin!.query<{ id: string }>(
      `insert into public.talents (user_id, name, vetting_status, open_to_employers) values ($1, 'Test member', 'vetted', true) returning id`,
      [member.userId],
    );
    const { rows: orgRows } = await admin!.query<{ id: string }>(
      `insert into public.organizations (name, organization_type, verification_status) values ('Hiring Co', 'company', 'verified') returning id`,
    );
    await admin!.query(
      `insert into public.contact_requests (talent_id, organization_id, requested_by_user_id, message, status)
       values ($1, $2, $3, 'We would like to talk about a role.', 'pending')`,
      [talentRows[0]!.id, orgRows[0]!.id, curator.userId],
    );
    const { rows: org2 } = await admin!.query<{ id: string }>(
      `insert into public.organizations (name, organization_type, verification_status) values ('Other Co', 'company', 'verified') returning id`,
    );
    await admin!.query(
      `insert into public.contact_requests (talent_id, organization_id, requested_by_user_id, message, status)
       values ($1, $2, $3, 'Another request that was declined.', 'declined')`,
      [talentRows[0]!.id, org2[0]!.id, curator.userId],
    );

    // Other member: one application of their own, which must not reach member.
    await apply(jobs[0]!, other, 'submitted');
  });

  afterAll(async () => {
    await admin?.end();
  });

  it('counts only the caller\'s own rows', async () => {
    const summary = await summaryFor(member);
    expect(summary.applications).toEqual({ total: 3, active: 2 });
    expect(summary.trackedJobs).toBe(1);
    expect(summary.pendingContactRequests).toBe(1);
    expect(summary.talentProfile).toMatchObject({ vettingStatus: 'vetted', openToEmployers: true });
  });

  it('shows zero, not someone else\'s activity, to a member with none', async () => {
    const summary = await summaryFor(other);
    expect(summary.applications).toEqual({ total: 1, active: 1 });
    expect(summary.trackedJobs).toBe(0);
    expect(summary.pendingContactRequests).toBe(0);
    expect(summary.talentProfile).toBeNull();
  });

  it('refuses a signed-out caller', async () => {
    await expect(dashboardRouter.createCaller({ user: null, session: {} }).summary()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});
