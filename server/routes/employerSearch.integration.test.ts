/**
 * Employer search profiles (EMP-002) against a real, fully migrated Postgres as the restricted `levav_app`
 * role. Covers who may save and read a profile, that a profile never shows another organisation's data, and
 * that a match is always discoverable talent with no contact details.
 *
 * Runs only when JOBS_IT_DATABASE_URL and JOBS_IT_ADMIN_URL are set (scripts/jobs-db-test.sh).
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

import { employerSearchRouter, MAX_ACTIVE_PROFILES } from './employerSearch.js';

interface Person { userId: string; email: string; accessLevel: 'standard' | 'admin' }

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;
const people: Record<string, Person> = {};
const orgs: Record<string, string> = {};
// A token only these fixtures contain, so results are never polluted by other tests' talent.
const token = `emps${crypto.randomUUID().replace(/-/g, '').slice(0, 10)}`;

function as(person: Person | null) {
  return employerSearchRouter.createCaller({ user: person, session: {} });
}

async function createPerson(key: string, email = `${key}-${crypto.randomUUID().slice(0, 8)}@example.com`) {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ name: `Test ${key}` })],
  );
  people[key] = { userId: rows[0]!.id, email, accessLevel: 'standard' };
  return people[key]!;
}

async function createOrg(key: string, ownerKey: string, verification: 'pending' | 'verified') {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.organizations (name, organization_type, verification_status) values ($1, 'company', $2) returning id`,
    [`${key} ${token}`, verification],
  );
  await admin!.query(
    `insert into public.organization_members (organization_id, user_id, org_role, status, joined_at)
     values ($1, $2, 'owner', 'active', now())`,
    [rows[0]!.id, people[ownerKey]!.userId],
  );
  orgs[key] = rows[0]!.id;
}

/** A talent row written directly. `adult: false` uses the test trigger's "unconfirmed-" convention (no age confirmation). */
async function createTalent(key: string, options: { vetting?: 'vetted' | 'pending'; open?: boolean; adult?: boolean; province?: string }) {
  const person = await createPerson(`talent-${key}`, options.adult === false ? `unconfirmed-${key}-${token}@example.com` : undefined);
  await admin!.query(
    `insert into public.talents (user_id, name, headline, province, town, skills, languages, availability, vetting_status, open_to_employers)
     values ($1, $2, $3, $4, 'Lusaka', '[]'::jsonb, '[]'::jsonb, 'now', $5, $6)`,
    [
      person.userId,
      `Candidate ${key}`,
      `Nurse ${token}`,
      options.province ?? 'Lusaka',
      options.vetting ?? 'vetted',
      options.open ?? true,
    ],
  );
  return person.userId;
}

describe.runIf(enabled)('employer search profiles against Postgres as levav_app', () => {
  let profileId = '';
  let vettedAdultId = '';

  beforeAll(async () => {
    await createPerson('verifiedEmployer');
    await createPerson('pendingEmployer');
    await createPerson('otherEmployer');
    await createPerson('stranger');
    await createOrg('verified', 'verifiedEmployer', 'verified');
    await createOrg('pending', 'pendingEmployer', 'pending');
    await createOrg('other', 'otherEmployer', 'verified');

    // Discoverable: vetted, opted in, adult, and in Lusaka.
    vettedAdultId = await createTalent('match', { vetting: 'vetted', open: true, adult: true, province: 'Lusaka' });
    // Not discoverable, in the same province and with the same keyword.
    await createTalent('not-vetted', { vetting: 'pending', open: true, adult: true, province: 'Lusaka' });
    await createTalent('not-open', { vetting: 'vetted', open: false, adult: true, province: 'Lusaka' });
    await createTalent('not-adult', { vetting: 'vetted', open: true, adult: false, province: 'Lusaka' });
    // Discoverable but in another province.
    await createTalent('other-province', { vetting: 'vetted', open: true, adult: true, province: 'Copperbelt' });
  });

  afterAll(async () => {
    await admin?.end();
  });

  it('refuses a stranger and an unverified organisation', async () => {
    await expect(as(null).list()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(as(people.stranger!).list()).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'VERIFIED_EMPLOYER_ONLY' });
    await expect(as(people.pendingEmployer!).create({ name: 'Nurses', filters: { q: token } }))
      .rejects.toMatchObject({ code: 'FORBIDDEN', message: 'VERIFIED_EMPLOYER_ONLY' });
  });

  it('saves a profile for the verified organisation and reports its criteria', async () => {
    const saved = await as(people.verifiedEmployer!).create({
      name: 'Nurses in Lusaka',
      filters: { q: token, provinces: ['Lusaka'] },
    });
    profileId = saved.id;
    expect(saved).toMatchObject({ name: 'Nurses in Lusaka', active: true, criteria: ['keyword', 'province'] });
  });

  it('refuses a profile with no criterion', async () => {
    await expect(as(people.verifiedEmployer!).create({ name: 'Everyone', filters: {} }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('returns only discoverable talent that matches every criterion, with no contact details', async () => {
    const result = await as(people.verifiedEmployer!).matches({ id: profileId });
    expect(result.items.map((item) => item.id)).toEqual([expect.any(String)]);
    const [only] = result.items;
    expect(only).toBeDefined();
    // Contact details and the account id are never in a match.
    expect(Object.keys(only!)).not.toEqual(expect.arrayContaining(['phone', 'email', 'userId']));
    expect(only).not.toHaveProperty('phone');
    expect(only).not.toHaveProperty('email');
    // The one match is the vetted, opted-in, adult Lusaka talent.
    const ids = await admin!.query<{ id: string }>(`select id from public.talents where user_id = $1`, [vettedAdultId]);
    expect(only!.id).toBe(ids.rows[0]!.id);
    expect(result.total).toBe(1);
  });

  it('keeps one organisation\'s profiles out of another\'s reach', async () => {
    expect(await as(people.otherEmployer!).list()).toEqual([]);
    await expect(as(people.otherEmployer!).matches({ id: profileId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(as(people.otherEmployer!).update({ id: profileId, name: 'Taken' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const mine = await as(people.verifiedEmployer!).list();
    expect(mine.map((p) => p.id)).toEqual([profileId]);
  });

  it('archives and reactivates a profile without deleting it', async () => {
    await as(people.verifiedEmployer!).update({ id: profileId, active: false });
    await expect(as(people.verifiedEmployer!).matches({ id: profileId }))
      .rejects.toMatchObject({ code: 'PRECONDITION_FAILED', message: 'PROFILE_ARCHIVED' });
    expect((await as(people.verifiedEmployer!).list())[0]).toMatchObject({ id: profileId, active: false });
    await as(people.verifiedEmployer!).update({ id: profileId, active: true });
    expect((await as(people.verifiedEmployer!).matches({ id: profileId })).total).toBe(1);
  });

  it('refuses an update that changes nothing', async () => {
    await expect(as(people.verifiedEmployer!).update({ id: profileId })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('caps the number of active profiles per organisation', async () => {
    const owner = as(people.verifiedEmployer!);
    const existing = (await owner.list()).filter((p) => p.active).length;
    for (let i = existing; i < MAX_ACTIVE_PROFILES; i += 1) {
      await owner.create({ name: `Search ${i}`, filters: { q: `${token}-${i}` } });
    }
    await expect(owner.create({ name: 'One too many', filters: { q: token } }))
      .rejects.toMatchObject({ code: 'PRECONDITION_FAILED', message: 'PROFILE_LIMIT' });
  });
});
