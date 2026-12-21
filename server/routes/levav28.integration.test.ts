/**
 * Levav 28 level confirmation against a fully migrated Postgres as `levav_app`. The user id comes from
 * the verified session only: a client-supplied user id is refused, and a confirmation is written for the
 * caller and no one else.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { levav28Router } from './levav28.js';
import { AGE_CONFIRMATION_REQUIRED } from '../lib/ageGate.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const caller = (who: Person | null) => levav28Router.createCaller({ user: who as Person, session: {} } as never);

/**
 * The test database auto-confirms the age gate for every fixture except emails starting with
 * "unconfirmed-" (scripts/jobs-db-test-age-trigger.sql). So an adult is a normal fixture and a
 * caller who has not confirmed their age is an "unconfirmed-" fixture.
 */
async function person(adult: boolean): Promise<Person> {
  const email = `${adult ? '' : 'unconfirmed-'}levav28-route-${randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email) values ($1) returning id`, [email]);
  return { userId: rows[0]!.id, email, accessLevel: 'standard' };
}

async function refusal(run: () => Promise<unknown>): Promise<{ code?: string; message: string } | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const e = error as { code?: string; message: string };
    return { code: e.code, message: e.message };
  }
}

describeDb('Levav 28 level confirmation route (database)', () => {
  afterAll(async () => {
    await admin?.end();
  });

  it('refuses an unauthenticated caller', async () => {
    expect((await refusal(() => caller(null).confirmLevel({ level: 'staff_accountant' })))?.code).toBe('UNAUTHORIZED');
  });

  it('refuses a caller who has not confirmed they are 18 or over', async () => {
    const unconfirmed = await person(false);
    const result = await refusal(() => caller(unconfirmed).confirmLevel({ level: 'staff_accountant' }));
    expect(result?.code).toBe('FORBIDDEN');
    expect(result?.message).toBe(AGE_CONFIRMATION_REQUIRED);
  });

  it('confirms the caller\'s own level and returns the confirmation id', async () => {
    const adult = await person(true);
    const out = await caller(adult).confirmLevel({ level: 'staff_accountant' });
    expect(out.level).toBe('staff_accountant');
    const { rows } = await admin!.query(`select user_id, level from public.levav28_level_confirmations where id = $1`, [out.confirmationId]);
    expect(rows).toEqual([{ user_id: adult.userId, level: 'staff_accountant' }]);
  });

  it('refuses a client-supplied user id instead of ignoring it', async () => {
    const adult = await person(true);
    const other = await person(true);
    const result = await refusal(() => caller(adult).confirmLevel({ level: 'staff_accountant', userId: other.userId } as never));
    expect(result?.code).toBe('BAD_REQUEST');
    const { rows } = await admin!.query(`select count(*)::int as n from public.levav28_level_confirmations where user_id = $1`, [other.userId]);
    expect(rows[0].n).toBe(0);
  });

  it('refuses a level outside the five known levels', async () => {
    const adult = await person(true);
    expect((await refusal(() => caller(adult).confirmLevel({ level: 'chief_executive' } as never)))?.code).toBe('BAD_REQUEST');
  });
});
