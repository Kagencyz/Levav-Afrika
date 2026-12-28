import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { eq, sql } from 'drizzle-orm';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});
import { db } from '../../db/connection.js';
import { authAttempts } from '../../db/schema.js';
import { createContext } from '../context.js';
import { signToken } from './jwt.js';
import { countAttempt, forgiveSignIn, signInLimits, uncountAttempt } from './authLimit.js';

describe.skipIf(!enabled)('limits on guessing passwords (PDR-0061)', () => {
  const person = () => `${randomUUID()}@example.com`;
  const place = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  it('lets eight through and stops the ninth, even when they arrive together', async () => {
    const limits = signInLimits(person(), place());
    const waits = await Promise.all(Array.from({ length: 12 }, () => countAttempt(limits)));
    expect(waits.filter((wait) => wait === 0)).toHaveLength(8);
    expect(Math.max(...waits)).toBeLessThanOrEqual(900);
  });
  it('does not shut the owner out because a stranger guessed from somewhere else', async () => {
    const email = person();
    const stranger = signInLimits(email, place());
    for (let i = 0; i < 12; i += 1) await countAttempt(stranger);
    expect(await countAttempt(signInLimits(email, place()))).toBe(0);
  });
  it('stops one network trying many accounts', async () => {
    const ip = place();
    const waits = [];
    for (let i = 0; i < 102; i += 1) waits.push(await countAttempt(signInLimits(person(), ip)));
    expect(waits.filter((wait) => wait === 0)).toHaveLength(100);
  });
  it('starts again after a right password, an outage or the end of the window', async () => {
    const limits = signInLimits(person(), place());
    for (let i = 0; i < 8; i += 1) await countAttempt(limits);
    await uncountAttempt(limits);
    expect(await countAttempt(limits)).toBe(0);
    expect(await countAttempt(limits)).toBeGreaterThan(0);
    await db.update(authAttempts).set({ windowStart: sql`now() - interval '16 minutes'` }).where(eq(authAttempts.key, limits[0]!.key));
    expect(await countAttempt(limits)).toBe(0);
    for (let i = 0; i < 7; i += 1) await countAttempt(limits);
    await forgiveSignIn(limits);
    expect(await countAttempt(limits)).toBe(0);
  });
  it('keeps no email or address', async () => {
    const email = person();
    await countAttempt(signInLimits(email, place()));
    const rows = await db.select().from(authAttempts);
    expect(rows.every((row) => /^[0-9a-f]{64}$/.test(row.key))).toBe(true);
  });
  it('takes admin rights away at once, not when the sign-in runs out', async () => {
    const admin = new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL });
    const email = person();
    const { rows } = await admin.query(`insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"Ada Admin"}') returning id`, [email]);
    const userId = rows[0].id as string;
    const token = await signToken({ userId, email, accessLevel: 'admin' });
    const level = async () => (await createContext(new Request('https://x.test', { headers: { cookie: `levav_auth_token=${token}` } }))).user?.accessLevel;
    expect(await level()).toBe('standard');
    await admin.query(`update users set access_level = 'admin' where id = $1`, [userId]);
    expect(await level()).toBe('admin');
    await admin.query(`update users set access_level = 'standard' where id = $1`, [userId]);
    expect(await level()).toBe('standard');
    await admin.end();
  });
  it('gives browsers no way to write the career lists or read the counts', async () => {
    const admin = new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL });
    const { rows } = await admin.query(`select distinct table_name, privilege_type from information_schema.role_table_grants where table_schema = 'public' and grantee in ('anon', 'authenticated') and (privilege_type <> 'SELECT' or table_name in ('auth_attempts', 'taxonomy_audit_log'))`);
    expect(rows).toEqual([]);
    await admin.end();
  });
});
