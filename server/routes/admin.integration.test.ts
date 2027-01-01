/** Admin overview against a real, fully migrated Postgres as levav_app. */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { adminRouter } from './admin.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;

describe.runIf(enabled)('admin.overview against Postgres as levav_app', () => {
  afterAll(async () => { await admin?.end(); });

  it('returns live counts that match the tables', async () => {
    const overview = await adminRouter
      .createCaller({ user: { userId: crypto.randomUUID(), email: 'a@example.com', accessLevel: 'admin' }, session: {} })
      .overview();
    const { rows } = await admin!.query(`select
      (select count(*)::int from users where deleted_at is null) as users,
      (select count(*)::int from talents where vetting_status = 'pending') as waiting,
      (select count(*)::int from job_applications) as applications`);
    expect(overview.users.total).toBe(rows[0].users);
    expect(overview.talent.waiting).toBe(rows[0].waiting);
    expect(overview.applications.total).toBe(rows[0].applications);
    expect(overview.ai.costAllTimeUsd).toBeGreaterThanOrEqual(0);
  });

  it('counts only what each queue and the public site would show', async () => {
    const caller = adminRouter.createCaller({ user: { userId: crypto.randomUUID(), email: 'a@example.com', accessLevel: 'admin' }, session: {} });
    const before = await caller.overview();

    const { rows: [poster] } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`,
      [`overview-${crypto.randomUUID().slice(0, 8)}@example.com`],
    );
    const afterUser = await caller.overview();
    expect(afterUser.users.total).toBe(before.users.total + 1);
    expect(afterUser.users.lastWeek).toBe(before.users.lastWeek + 1);

    // A soft-deleted account no longer counts.
    await admin!.query(`update public.users set deleted_at = now() where id = $1`, [poster!.id]);
    // An open, unexpired job whose closing date has passed is not "open now" (matches publiclyVisible()).
    await admin!.query(
      `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category,
         employment_type, work_mode, seniority, apply_method, apply_url, source_url, source_name, status, expires_at, closes_at)
       values ('curated', $1, 'Closed Ltd', 'Closed role', 'Closing date has passed.', 'accounting-finance',
         'full_time', 'on_site', 'senior', 'external_url', 'https://example.com/apply', 'https://example.com/job', 'Example', 'open', now() + interval '30 days', now() - interval '1 day')`,
      [poster!.id],
    );
    // Archived organisations are not waiting and not verified (matches adminOrganizationQueue).
    await admin!.query(
      `insert into public.organizations (name, organization_type, verification_status, archived_at)
       values ('Archived pending', 'company', 'pending', now()), ('Archived verified', 'company', 'verified', now())`,
    );

    // An advert Levav found and nobody has looked at yet. One still to be read is not waiting for an admin.
    await admin!.query(`insert into public.job_drafts (source_name, advert_url, advert_title, status) values ('Example', 'https://example.com/a-' || gen_random_uuid(), 'A', 'pending'), ('Example', 'https://example.com/b-' || gen_random_uuid(), 'B', 'queued')`);

    const after = await caller.overview();
    expect(after.jobs.adverts).toBe(before.jobs.adverts + 1);
    expect(after.jobs.waiting).toBe(before.jobs.waiting);
    expect(after.users.total).toBe(before.users.total);
    expect(after.users.lastWeek).toBe(before.users.lastWeek);
    expect(after.jobs.open).toBe(before.jobs.open);
    expect(after.organisations.waiting).toBe(before.organisations.waiting);
    expect(after.organisations.verified).toBe(before.organisations.verified);
  });

  it('refuses members who are not admins, and signed-out callers', async () => {
    await expect(adminRouter.createCaller({ user: { userId: crypto.randomUUID(), email: 'm@example.com', accessLevel: 'standard' }, session: {} }).overview())
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(adminRouter.createCaller({ user: null, session: {} }).overview()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});
