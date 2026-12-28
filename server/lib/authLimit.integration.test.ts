import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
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
import { authAttempts, jobs } from '../../db/schema.js';
import { jobPreview, wantsPreview } from './jobPreview.js';
import { createContext } from '../context.js';
import { signToken } from './jwt.js';
import { clearEndedAttempts, confirmationWait, signInAttempt } from './authLimit.js';

describe.skipIf(!enabled)('limits on guessing passwords (PDR-0061)', () => {
  const person = () => `${randomUUID()}@example.com`;
  const place = () => `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;

  const tries = async (n: number, email: string | (() => string), from: string) => {
    let through = 0;
    for (let i = 0; i < n; i += 1) if (!(await signInAttempt(typeof email === 'string' ? email : email(), from)).wait) through += 1;
    return through;
  };

  it('lets eight through and stops the ninth, even when they arrive together', async () => {
    const [email, from] = [person(), place()];
    const waits = (await Promise.all(Array.from({ length: 12 }, () => signInAttempt(email, from)))).map((attempt) => attempt.wait);
    expect(waits.filter((wait) => wait === 0)).toHaveLength(8);
    expect(Math.max(...waits)).toBeLessThanOrEqual(900);
  });
  it('does not let one stranger shut the owner out, however long they go on', async () => {
    const email = person();
    expect(await tries(120, email, place())).toBe(8);
    expect((await signInAttempt(email, place())).wait).toBe(0);
  });
  it('does not let one person use up a shared network', async () => {
    const shared = place();
    await tries(150, person(), shared);
    expect((await signInAttempt(person(), shared)).wait).toBe(0);
  });
  it('stops many places trying one account, but lets the owner in where they have signed in before', async () => {
    const [email, home] = [person(), place()];
    await (await signInAttempt(email, home)).succeeded();
    let through = 0;
    for (let i = 0; i < 10; i += 1) through += await tries(8, email, place());
    expect(through).toBe(50);
    expect((await signInAttempt(email, place())).wait).toBeGreaterThan(0);
    expect(await tries(12, email, home)).toBe(8);
  });
  it('stops one place trying many accounts, but not a member who has signed in there', async () => {
    const [from, member] = [place(), person()];
    await (await signInAttempt(member, from)).succeeded();
    expect(await tries(130, person, from)).toBe(100);
    expect((await signInAttempt(member, from)).wait).toBe(0);
  });
  it('starts again after a right password, an outage or the end of the wait', async () => {
    const [email, from] = [person(), place()];
    await tries(7, email, from);
    await (await signInAttempt(email, from)).forget();
    const eighth = await signInAttempt(email, from);
    expect(eighth.wait).toBe(0);
    await eighth.succeeded();
    expect(await tries(9, email, from)).toBe(8);
    await db.update(authAttempts).set({ expiresAt: sql`now() - interval '1 minute'` });
    expect((await signInAttempt(email, from)).wait).toBe(0);
  });
  it('does not let a stranger use up somebody else’s confirmation emails', async () => {
    const [email, stranger] = [person(), place()];
    const waits = [];
    for (let i = 0; i < 40; i += 1) waits.push(await confirmationWait('resend', email, stranger));
    expect(waits.filter((wait) => wait === 0)).toHaveLength(5);
    expect(await confirmationWait('register', email, place())).toBe(0);
    expect(await confirmationWait('resend', email, place())).toBe(0);
  });
  it('keeps no email or address, and clears what has ended', async () => {
    await tries(2, person, place());
    const rows = await db.select().from(authAttempts);
    expect(rows.every((row) => /^[0-9a-f]{64}$/.test(row.key))).toBe(true);
    const [first] = rows;
    await db.update(authAttempts).set({ expiresAt: sql`now() - interval '1 minute'` }).where(eq(authAttempts.key, first!.key));
    expect(await clearEndedAttempts()).toBeGreaterThan(0);
    expect(await db.select().from(authAttempts).where(eq(authAttempts.key, first!.key))).toEqual([]);
    // Only what has ended can go.
    const kept = await db.delete(authAttempts).returning({ key: authAttempts.key });
    expect(kept).toEqual([]);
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

describe.skipIf(!enabled)('a job shared on WhatsApp (PDR-0060)', () => {
  it('shows that job, safely, and nothing for a job the public cannot see', async () => {
    const admin = new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL });
    const open = await db.select().from(jobs).where(eq(jobs.status, 'open')).limit(1);
    const job = open[0]!;
    await admin.query(`update jobs set title = '<b>Cook</b> & "Baker"', status = 'open', closes_at = null, expires_at = now() + interval '5 days' where id = $1`, [job.id]);
    const html = await jobPreview(job.id);
    expect(html).toContain('&lt;b&gt;Cook&lt;/b&gt; &amp; &quot;Baker&quot; at ');
    expect(html).toContain(`<link rel="canonical" href="https://www.levavtalent.com/jobs/${job.id}">`);
    expect(html).not.toContain('<b>');
    await admin.query(`update jobs set status = 'closed' where id = $1`, [job.id]);
    expect(await jobPreview(job.id)).toBeNull();
    expect(await jobPreview('../etc')).toBeNull();
    await admin.end();
  });
  it('asks vercel.json to send the same apps as the server answers', () => {
    const { rewrites } = JSON.parse(readFileSync('vercel.json', 'utf8'));
    const rule = new RegExp(`^${rewrites.find((r: { source: string }) => r.source === '/jobs/:id').has[0].value}$`);
    for (const agent of ['WhatsApp/2.23.20.0 A', 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)', 'LinkedInBot/1.0', 'Mozilla/5.0 (compatible; Googlebot/2.1)', 'Mozilla/5.0 (Linux; Android 12) Chrome/120']) expect(rule.test(agent)).toBe(wantsPreview(agent));
  });
});
