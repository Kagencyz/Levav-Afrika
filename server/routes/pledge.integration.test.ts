/**
 * PDR-0032 Levav Pledge against a real, fully migrated Postgres as the
 * restricted `levav_app` role: sign-in required, the current version only,
 * the member's own typed name, first signature kept, one member never
 * affects another, and the table cannot be read or changed by anon or
 * authenticated, or have signatures deleted, even by the app.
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

import { PLEDGE_VERSION, pledgeRouter } from './pledge.js';
import { talentRouter } from './talent.js';

interface Person { userId: string; email: string; accessLevel: 'standard' }
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;

async function person(key: string): Promise<Person> {
  const email = `pledge-${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
  return { userId: rows[0]!.id, email, accessLevel: 'standard' };
}
const caller = (who: Person | null) => pledgeRouter.createCaller({ user: who, session: {} });

describe.runIf(enabled)('pledge against Postgres as levav_app', () => {
  let ada: Person;
  let ben: Person;
  let employer: Person;
  beforeAll(async () => {
    ada = await person('ada');
    ben = await person('ben');
    employer = await person('employer');
    // Ada and Ben are talent; the employer has no talent profile.
    for (const who of [ada, ben]) await admin!.query(`insert into public.talents (user_id, name) values ($1, 'Talent')`, [who.userId]);
  });
  afterAll(async () => {
    await admin?.end();
    await app?.end();
  });

  it('requires a signed-in member', async () => {
    await expect(caller(null).status()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(caller(null).sign({ version: PLEDGE_VERSION, name: 'Ada Phiri', accept: true })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('asks only talent: employers and clients are never required to sign', async () => {
    expect(await caller(employer).status()).toMatchObject({ required: false, signed: false });
    expect(await caller(ada).status()).toMatchObject({ required: true, signed: false });
  });

  it('refuses to set up a new talent profile until the pledge is signed', async () => {
    const newcomer = await person('newcomer');
    const profile = {
      name: 'Chola Mwale', headline: 'Accountant', province: 'Lusaka', skills: ['Excel'], languages: ['English'],
      availability: 'now', openToEmployers: true,
    };
    const talentApi = talentRouter.createCaller({ user: newcomer, session: {} });
    await expect(talentApi.saveOwnProfile(profile as never)).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
    await caller(newcomer).sign({ version: PLEDGE_VERSION, name: 'Chola Mwale', accept: true });
    await expect(talentApi.saveOwnProfile(profile as never)).resolves.toMatchObject({ id: expect.any(String) });
    expect(await caller(newcomer).status()).toMatchObject({ required: true, signed: true });
  });

  it('starts unsigned, and refuses a blank name, no tick, or an old version', async () => {
    expect(await caller(ada).status()).toMatchObject({ version: PLEDGE_VERSION, signed: false, signedAt: null });
    await expect(caller(ada).sign({ version: PLEDGE_VERSION, name: '   ', accept: true })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(caller(ada).sign({ version: PLEDGE_VERSION, name: 'Ada Phiri', accept: false as never })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(caller(ada).sign({ version: '2020-01-01', name: 'Ada Phiri', accept: true })).rejects.toMatchObject({ code: 'CONFLICT', message: 'PLEDGE_CHANGED' });
    // A signature needs real letters: no zero-width, control or format characters.
    for (const name of ['\u200b\u200b', 'Ada\nPhiri', 'Ada\u0000Phiri', 'Ada Phiri\u0007', '12', '--']) {
      await expect(caller(ada).sign({ version: PLEDGE_VERSION, name, accept: true })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    }
    expect((await caller(ada).status()).signed).toBe(false);
  });

  it('signs with the typed name, keeps the first signature, and never signs for anyone else', async () => {
    const signed = await caller(ada).sign({ version: PLEDGE_VERSION, name: '  Ada Phiri ', accept: true });
    expect(signed).toMatchObject({ signed: true, signedName: 'Ada Phiri' });
    const again = await caller(ada).sign({ version: PLEDGE_VERSION, name: 'Someone Else', accept: true });
    expect(again.signedName).toBe('Ada Phiri');
    expect(new Date(again.signedAt).getTime()).toBe(new Date(signed.signedAt).getTime());
    expect((await caller(ben).status()).signed).toBe(false);
    const { rows } = await admin!.query(`select count(*)::int as n from public.pledge_signatures where user_id = $1`, [ada.userId]);
    expect(rows[0].n).toBe(1);
  });

  it('cannot be deleted or changed by the app, nor reached by anon or authenticated', async () => {
    await expect(app!.query(`delete from public.pledge_signatures`)).rejects.toThrow(/permission denied/);
    await expect(app!.query(`update public.pledge_signatures set signed_name = 'x'`)).rejects.toThrow(/permission denied/);
    const { rows } = await admin!.query(
      `select count(*)::int as n from information_schema.role_table_grants where table_name = 'pledge_signatures' and grantee in ('anon', 'authenticated', 'PUBLIC')`);
    expect(rows[0].n).toBe(0);
  });
});
