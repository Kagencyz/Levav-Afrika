/**
 * PDR-0031 "Your matches" against a real, fully migrated Postgres as the
 * restricted `levav_app` role. Tested: the three states (no profile, nothing
 * to match on, matches), reasons and notes for a role taken from the job
 * title, field and skill matches, closed or expired listings never shown,
 * unrelated jobs left out, another member's profile never used, the
 * ranking weight never sent, and the procedure requires a signed-in member.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { jobsRouter } from '../routes/jobs.js';

interface Person { userId: string; email: string; accessLevel: 'standard' }
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 8);

async function person(key: string): Promise<Person> {
  const email = `match-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
  return { userId: rows[0]!.id, email, accessLevel: 'standard' };
}

async function roleId(name: string) {
  const { rows } = await admin!.query<{ id: string }>(`select id from public.career_roles where name = $1 and active limit 1`, [name]);
  return rows[0]!.id;
}

async function job(postedBy: string, fields: { title: string; category: string; skills?: string[]; seniority?: string; province?: string | null; workMode?: string; status?: string; expired?: boolean; closed?: boolean }) {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category, skills,
       employment_type, work_mode, seniority, province, apply_method, source_name, source_url, status, expires_at, closes_at, published_at, apply_url)
     values ('curated', $1, 'Kafue Water', $2, 'A real vacancy description for testing.', $3, $4::jsonb,
       'full_time', $5, $6, $7, 'external_url', 'Test source', $8, $9,
       case when $10 then now() - interval '1 day' else now() + interval '30 days' end,
       case when $11 then now() - interval '1 hour' else null end,
       now(), 'https://example.com/apply')
     returning id`,
    [postedBy, `${fields.title} ${tag}`.trim(), fields.category, JSON.stringify(fields.skills ?? []), fields.workMode ?? 'on_site',
      fields.seniority ?? 'mid', fields.province === undefined ? 'Lusaka' : fields.province, `https://example.com/${crypto.randomUUID()}`,
      fields.status ?? 'open', fields.expired ?? false, fields.closed ?? false],
  );
  return rows[0]!.id;
}

const matchesFor = (who: Person) => jobsRouter.createCaller({ user: who, session: {} }).myMatches();

describe.runIf(enabled)('jobs.myMatches against Postgres as levav_app', () => {
  let member: Person;
  let other: Person;
  let poster: Person;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    member = await person('member');
    other = await person('other');
    poster = await person('poster');
    // Only this test's listings are open.
    await admin!.query(`update public.jobs set status = 'closed' where status = 'open'`);
    ids.role = await job(poster.userId, { title: 'Senior Accountant', category: 'accounting-finance', skills: ['Excel', 'IFRS', 'Payroll'], seniority: 'senior' });
    ids.field = await job(poster.userId, { title: 'Finance Manager', category: 'accounting-finance', seniority: 'executive', province: 'Copperbelt' });
    ids.skill = await job(poster.userId, { title: 'Office Administrator', category: 'administration', skills: ['excel'], workMode: 'remote', province: null });
    ids.unrelated = await job(poster.userId, { title: 'Nurse', category: 'healthcare', skills: ['Patient care'] });
    ids.closed = await job(poster.userId, { title: 'Accountant (closed)', category: 'accounting-finance', status: 'closed' });
    ids.expired = await job(poster.userId, { title: 'Accountant (expired)', category: 'accounting-finance', expired: true });
    ids.pastClosing = await job(poster.userId, { title: 'Accountant (past closing)', category: 'accounting-finance', closed: true });
  });
  afterAll(async () => {
    await admin?.end();
  });

  it('requires a signed-in member', async () => {
    await expect(jobsRouter.createCaller({ user: null, session: {} }).myMatches()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('asks for a profile when there is none', async () => {
    expect(await matchesFor(member)).toEqual({ state: 'noProfile', total: 0, matches: [] });
  });

  it('asks for a role or skills when the profile has nothing to match on', async () => {
    await admin!.query(`insert into public.talents (user_id, name, province) values ($1, 'Mwila Banda', 'Lusaka')`, [member.userId]);
    expect(await matchesFor(member)).toMatchObject({ state: 'thin', total: 0 });
  });

  it('matches on the member\'s own role, field and skills, each with its reasons', async () => {
    await admin!.query(`update public.talents set role_id = $2, seniority = 'mid', skills = '["Excel","IFRS"]'::jsonb where user_id = $1`, [member.userId, await roleId('Accountant')]);
    // Another member's profile must never be used.
    await admin!.query(`insert into public.talents (user_id, name, province, skills) values ($1, 'Other', 'Lusaka', '["Patient care"]'::jsonb)`, [other.userId]);

    const result = await matchesFor(member);
    expect(result.state).toBe('ok');
    const byId = Object.fromEntries(result.matches.map((match) => [match.job.id, match]));
    expect(Object.keys(byId).sort()).toEqual([ids.role, ids.field, ids.skill].sort());
    expect(result.total).toBe(3);

    expect(byId[ids.role]!.reasons).toEqual([
      { kind: 'role', role: 'Accountant' },
      { kind: 'skills', skills: ['Excel', 'IFRS'] },
      { kind: 'place', province: 'Lusaka' },
    ]);
    expect(byId[ids.role]!.notes).toEqual([{ kind: 'missingSkills', skills: ['Payroll'] }]);
    expect(byId[ids.field]!.reasons[0]).toMatchObject({ kind: 'field' });
    expect(byId[ids.field]!.notes).toEqual(expect.arrayContaining([{ kind: 'level', level: 'executive' }, { kind: 'elsewhere', place: 'Copperbelt' }]));
    expect(byId[ids.skill]!.reasons).toEqual([{ kind: 'skills', skills: ['excel'] }, { kind: 'level', level: 'mid' }, { kind: 'remote' }]);

    // Closest first, and the ranking weight is never sent.
    expect(result.matches[0]!.job.id).toBe(ids.role);
    expect(JSON.stringify(result)).not.toMatch(/weight/);
  });

  it('counts past experience whose title names the job\'s role', async () => {
    const { rows } = await admin!.query<{ id: string }>(`select id from public.talents where user_id = $1`, [member.userId]);
    await admin!.query(`update public.talents set role_id = null, skills = '[]'::jsonb where id = $1`, [rows[0]!.id]);
    await admin!.query(`insert into public.talent_experience (talent_id, title, organisation_name, start_year) values ($1, 'Accountant', 'Zambeef', 2019)`, [rows[0]!.id]);
    const result = await matchesFor(member);
    const role = result.matches.find((match) => match.job.id === ids.role);
    expect(role?.reasons).toContainEqual({ kind: 'experience', title: 'Accountant' });
  });

  it('never reads a role into part of the member\'s own title, and treats blank skills as none', async () => {
    const { rows } = await admin!.query<{ id: string }>(`select id from public.talents where user_id = $1`, [member.userId]);
    await admin!.query(`delete from public.talent_experience where talent_id = $1`, [rows[0]!.id]);
    await admin!.query(`insert into public.talent_experience (talent_id, title, organisation_name, start_year) values ($1, 'Assistant to the Accountant', 'Zambeef', 2019)`, [rows[0]!.id]);
    const result = await matchesFor(member);
    expect(result.matches.flatMap((match) => match.reasons).some((reason) => reason.kind === 'experience')).toBe(false);
    expect(result.total).toBe(0);
    await admin!.query(`delete from public.talent_experience where talent_id = $1`, [rows[0]!.id]);
    await admin!.query(`update public.talents set skills = '["", "  "]'::jsonb where id = $1`, [rows[0]!.id]);
    expect(await matchesFor(member)).toMatchObject({ state: 'thin' });
  });
});
