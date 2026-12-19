/**
 * Age gate against a real, fully migrated Postgres as `levav_app`: applying, posting and
 * booking are refused until the member confirms they are 18 or older, and the confirmation
 * cannot be changed or removed through the app's database role.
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

import { onboardingRouter } from './onboarding.js';
import { quickworkRouter } from './quickwork.js';
import { AGE_CONFIRMATION_REQUIRED } from '../lib/ageGate.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);

async function person(key: string): Promise<Person> {
  const email = `unconfirmed-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"${key} Test"}') returning id`,
    [email],
  );
  const id = rows[0]!.id;
  await admin!.query(`update public.users set name = $2 where id = $1`, [id, `${key} Test`]);
  return { userId: id, email, accessLevel: 'standard' };
}

const onboarding = (who: Person) => onboardingRouter.createCaller({ user: who, session: {} });
const qw = (who: Person) => quickworkRouter.createCaller({ user: who, session: {} });

const listing = {
  offer: `Bookkeeping ${tag}`,
  category: 'accounting-finance' as const,
  skills: [],
  windows: [{ day: 'sat' as const, from: '09:00', to: '13:00' }],
  rate: 100,
  rateUnit: 'hour' as const,
  minHours: 2,
  maxHours: 8,
  province: 'Lusaka' as const,
  onSite: true,
  remote: false,
};

/** The error message a call throws, or null when it succeeds. */
async function refusal(call: () => Promise<unknown>): Promise<string | null> {
  try {
    await call();
    return null;
  } catch (error) {
    return (error as Error).message;
  }
}

describe.skipIf(!enabled)('age gate (PDR age confirmation)', () => {
  let young: Person;
  let adult: Person;

  beforeAll(async () => {
    young = await person('young');
    adult = await person('adult');
  });

  afterAll(async () => {
    await app?.end();
    await admin?.end();
  });

  it('refuses a listing from a member who has not confirmed', async () => {
    expect(await refusal(() => qw(young).saveListing(listing))).toBe(AGE_CONFIRMATION_REQUIRED);
  });

  it('refuses a task from a member who has not confirmed', async () => {
    const task = {
      title: 'Balance the November books',
      details: 'Reconcile the cash book and receipts for one month.',
      doneMeans: 'Cash book matches the bank statement.',
      category: 'accounting-finance' as const,
      remote: false,
      province: 'Lusaka' as const,
      startsOn: '2027-01-15',
      hours: 4,
      budget: 400,
      budgetUnit: 'job' as const,
    };
    expect(await refusal(() => qw(young).createTask(task))).toBe(AGE_CONFIRMATION_REQUIRED);
  });

  it('records the confirmation and lets the member through the gate', async () => {
    expect(await onboarding(adult).confirmAge()).toEqual({ confirmed: true });
    // The gate is passed; any later refusal must be a different, ordinary validation message.
    expect(await refusal(() => qw(adult).saveListing(listing))).not.toBe(AGE_CONFIRMATION_REQUIRED);
  });

  it('confirming twice is harmless', async () => {
    expect(await onboarding(adult).confirmAge()).toEqual({ confirmed: true });
    const { rows } = await admin!.query(`select count(*)::int as n from public.age_confirmations where user_id = $1`, [adult.userId]);
    expect(rows[0].n).toBe(1);
  });

  it('keeps the confirmation insert-only on the direct database path', async () => {
    await expect(app!.query(`update public.age_confirmations set confirmed_at = now() where user_id = $1`, [adult.userId])).rejects.toThrow();
    await expect(app!.query(`delete from public.age_confirmations where user_id = $1`, [adult.userId])).rejects.toThrow();
  });

  it('keeps the confirmation table closed to anon and authenticated', async () => {
    const { rows } = await admin!.query(
      `select grantee from information_schema.role_table_grants
       where table_schema = 'public' and table_name = 'age_confirmations' and grantee in ('anon', 'authenticated', 'PUBLIC')`,
    );
    expect(rows).toEqual([]);
  });
});
