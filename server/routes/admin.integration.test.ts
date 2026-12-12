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
      (select count(*)::int from users) as users,
      (select count(*)::int from talents where vetting_status = 'pending') as waiting,
      (select count(*)::int from job_applications) as applications`);
    expect(overview.users.total).toBe(rows[0].users);
    expect(overview.talent.waiting).toBe(rows[0].waiting);
    expect(overview.applications.total).toBe(rows[0].applications);
    expect(overview.ai.costAllTimeUsd).toBeGreaterThanOrEqual(0);
  });

  it('refuses members who are not admins, and signed-out callers', async () => {
    await expect(adminRouter.createCaller({ user: { userId: crypto.randomUUID(), email: 'm@example.com', accessLevel: 'standard' }, session: {} }).overview())
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(adminRouter.createCaller({ user: null, session: {} }).overview()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});
