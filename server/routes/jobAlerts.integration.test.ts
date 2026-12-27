/** PDR-0059 against a real, fully migrated Postgres as `levav_app`. The email service is a stub. */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});
let ip = 'test';
vi.mock('../context.js', () => ({ clientIpForSession: () => ip }));
import { jobAlertsRouter } from './jobAlerts.js';
import { runJobAlerts } from '../lib/jobAlerts/service.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const api = (email?: string) => jobAlertsRouter.createCaller({ user: email ? { userId: crypto.randomUUID(), email, accessLevel: 'standard' } : null, session: {} });
type Mail = { to: string[]; subject: string; text: string };
let mails: Mail[] = [];
let answer = () => new Response(JSON.stringify({ id: 'em_1' }), { status: 200 });
const wanted = { category: 'legal' as const, employmentType: null, province: 'Western' as const, frequency: 'weekly' as const };
const tokenIn = (mail: Mail) => /manage#([A-Za-z0-9_-]{43})/.exec(mail.text)![1]!;
const address = () => `alert-${crypto.randomUUID().slice(0, 8)}@example.com`;
const DAY = 86_400_000;

let owner: string;
async function job(title: string, over: { province?: string; category?: string; status?: string; daysAgo?: number } = {}) {
  await admin!.query(
    `insert into public.jobs (title, description, category, employment_type, work_mode, seniority, province, employer_name, source, source_name, source_url, apply_method, apply_url, skills, status, published_at, expires_at, posted_by_user_id)
     values ($1, 'Work.', $2, 'full_time', 'on_site', 'entry', $3, 'Mongu Chambers', 'curated', 'x', 'https://example.com', 'external_url', 'https://example.com', '[]', $4, now() - make_interval(days => $5), now() + interval '40 days', $6)`,
    [title, over.category ?? 'legal', over.province ?? 'Western', over.status ?? 'open', over.daysAgo ?? 0, owner]);
}

describe.runIf(enabled)('job alerts by email', { timeout: 60_000 }, () => {
  beforeEach(async () => {
    vi.stubEnv('RESEND_API_KEY', 're_x'); vi.stubEnv('JOB_ALERTS', 'on'); vi.stubEnv('JOB_ALERT_EMAILS_PER_DAY', '');
    ip = crypto.randomUUID(); mails = []; answer = () => new Response(JSON.stringify({ id: 'em_1' }), { status: 200 });
    vi.stubGlobal('fetch', vi.fn(async (_url: unknown, init?: RequestInit) => { mails.push(JSON.parse(String(init!.body))); return answer(); }));
    await admin!.query('delete from public.job_alerts');
    await admin!.query(`delete from public.jobs where employer_name = 'Mongu Chambers'`);
    owner ??= (await admin!.query(`insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"Alert Owner"}') returning id`, [address()])).rows[0].id;
  });
  afterAll(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await admin?.end(); });

  it('sends nothing but the first link until the owner of the address starts it', async () => {
    const email = address();
    await job('Clerk');
    expect(await api().create({ ...wanted, email: email.toUpperCase() })).toEqual({ state: 'check' });
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toEqual([email]);
    await runJobAlerts();
    expect(mails).toHaveLength(1);
    const token = tokenIn(mails[0]!);
    const waiting = await api().open({ token });
    expect(waiting).toMatchObject({ state: 'waiting', category: 'legal', province: 'Western', frequency: 'weekly', email: 'a•••@example.com' });
    expect(JSON.stringify(waiting)).not.toContain(email);
    expect(await api().start({ token })).toMatchObject({ state: 'on' });
    expect(await runJobAlerts()).toMatchObject({ sent: 1, stoppedBy: 'done' });
    expect(mails[1]!.subject).toBe('1 new job: Legal, Western');
  });

  it('gives a stranger the same answer for a known address, and sends no second message', async () => {
    const email = address();
    await api().create({ ...wanted, email });
    expect(await api().create({ ...wanted, email })).toEqual({ state: 'check' });
    await api().start({ token: tokenIn(mails[0]!) });
    expect(await api().create({ ...wanted, frequency: 'daily', email })).toEqual({ state: 'check' });
    expect(mails).toHaveLength(1);
    // And cannot change how often it comes.
    expect(await api().open({ token: tokenIn(mails[0]!) })).toMatchObject({ frequency: 'weekly' });
  });

  it('never sends one address more than four first messages in 30 days, whatever is stopped between', async () => {
    const email = address();
    for (const province of ['Western', 'Lusaka', 'Central', 'Eastern', 'Southern'] as const) {
      expect(await api().create({ ...wanted, province, email })).toEqual({ state: 'check' });
      if (mails.length < 4) await api().stop({ token: tokenIn(mails.at(-1)!) });
    }
    expect(mails).toHaveLength(4);
  });

  it('starts at once for the signed-in owner only, up to three alerts', async () => {
    const email = address();
    expect(await api(address()).create({ ...wanted, email })).toEqual({ state: 'check' });
    expect(mails).toHaveLength(1);
    expect(await api(email).create({ ...wanted, email })).toEqual({ state: 'on' });
    await api(email).create({ ...wanted, province: 'Lusaka', email });
    await api(email).create({ ...wanted, province: 'Central', email });
    await expect(api(email).create({ ...wanted, province: 'Eastern', email })).rejects.toMatchObject({ message: 'ALERT_TOO_MANY' });
    // Changing one they have is still allowed.
    expect(await api(email).create({ ...wanted, frequency: 'daily', email })).toEqual({ state: 'on' });
    expect(mails).toHaveLength(1);
  });

  it('sends only matching open jobs, once, and not again before its time', async () => {
    const email = address();
    await job('Right'); await job('Elsewhere', { province: 'Lusaka' }); await job('Other field', { category: 'sales' });
    await job('Waiting', { status: 'pending_review' }); await job('Too old', { daysAgo: 20 });
    await api(email).create({ ...wanted, email });
    // Two servers at the same moment.
    const runs = await Promise.all([runJobAlerts(), runJobAlerts()]);
    expect(runs[0]!.sent + runs[1]!.sent).toBe(1);
    expect(mails[0]!.text).toContain('Right');
    for (const other of ['Elsewhere', 'Other field', 'Waiting', 'Too old']) expect(mails[0]!.text).not.toContain(other);
    await job('Later');
    expect((await runJobAlerts(new Date(Date.now() + 3 * DAY))).sent).toBe(0);
    expect((await runJobAlerts(new Date(Date.now() + 7 * DAY))).sent).toBe(1);
    expect(mails[1]!.text).toContain('Later');
    expect(mails[1]!.text).not.toContain('Right');
    // Nothing new, no email.
    expect((await runJobAlerts(new Date(Date.now() + 15 * DAY))).sent).toBe(0);
  });

  it('keeps the jobs for the next run when an email is refused', async () => {
    const email = address();
    await job('Kept');
    await api(email).create({ ...wanted, email });
    answer = () => new Response(JSON.stringify({ name: 'daily_quota_exceeded' }), { status: 429 });
    expect(await runJobAlerts()).toMatchObject({ failed: 1, sent: 0, stoppedBy: 'provider' });
    answer = () => new Response(JSON.stringify({ id: 'em_2' }), { status: 200 });
    expect(await runJobAlerts()).toMatchObject({ sent: 1 });
    expect(mails.at(-1)!.text).toContain('Kept');
  });

  it('stops at the day limit, and keeps room for people starting an alert', async () => {
    vi.stubEnv('JOB_ALERT_EMAILS_PER_DAY', '12');
    await job('Shared');
    for (let i = 0; i < 4; i += 1) { const email = address(); await api(email).create({ ...wanted, email }); }
    expect(await runJobAlerts()).toMatchObject({ sent: 2, stoppedBy: 'day_limit' });
    const known = address();
    await api().create({ ...wanted, email: known });
    await Promise.all(Array.from({ length: 9 }, () => api().create({ ...wanted, email: address() })));
    // Full reads the same for an address with an alert and one without.
    for (const email of [known, address()]) await expect(api().create({ ...wanted, email })).rejects.toMatchObject({ message: 'ALERT_BUSY' });
    // Signing in with your own address needs no email, so it still works.
    const own = address();
    expect(await api(own).create({ ...wanted, email: own })).toEqual({ state: 'on' });
  });

  it('keeps the emails that carry jobs when strangers use up every start', async () => {
    vi.stubEnv('JOB_ALERT_EMAILS_PER_DAY', '11');
    await job('Reserved');
    const email = address(); await api(email).create({ ...wanted, email });
    await Promise.all(Array.from({ length: 10 }, () => api().create({ ...wanted, email: address() })));
    await expect(api().create({ ...wanted, email: address() })).rejects.toMatchObject({ message: 'ALERT_BUSY' });
    expect(await runJobAlerts()).toMatchObject({ sent: 1 });
  });

  it('answers a stranger alike in words and in time, even when the email is refused', async () => {
    const known = address();
    await api().create({ ...wanted, email: known });
    const time = async (email: string) => { const from = Date.now(); expect(await api().create({ ...wanted, email })).toEqual({ state: 'check' }); return Date.now() - from; };
    const usual = await time(known);
    const slow = vi.fn((_url: unknown, init?: RequestInit) => new Promise<Response>((_resolve, reject) => { init!.signal!.addEventListener('abort', () => reject(init!.signal!.reason)); }));
    const refused = (status: number, name: string) => vi.fn(async () => new Response(JSON.stringify({ name }), { status }));
    for (const service of [refused(422, 'validation_error'), refused(429, 'rate_limit_exceeded'), refused(503, 'x'), slow]) {
      vi.stubGlobal('fetch', service);
      expect(Math.abs((await time(address())) - usual)).toBeLessThan(200);
      expect(service).toHaveBeenCalledTimes(1);
    }
  });

  it('closes the form to an address whose owner says it was not them', async () => {
    const email = address();
    await api().create({ ...wanted, email });
    expect(await api().refuse({ token: tokenIn(mails[0]!) })).toEqual({ state: 'stopped' });
    for (const province of ['Lusaka', 'Central'] as const) expect(await api().create({ ...wanted, province, email })).toEqual({ state: 'check' });
    expect(mails).toHaveLength(1);
    expect(await api(email).create({ ...wanted, email })).toEqual({ state: 'on' });
  });

  it('brings the jobs back once when nobody knows whether an email arrived', async () => {
    const email = address(); const second = address(); const third = address();
    await job('Uncertain');
    for (const own of [email, second, third]) await api(own).create({ ...wanted, email: own });
    answer = () => new Response('{}', { status: 503 });
    // Two in a row mean the service is down, so the third keeps its turn.
    expect(await runJobAlerts()).toMatchObject({ unknown: 2, sent: 0, stoppedBy: 'provider' });
    answer = () => new Response(JSON.stringify({ id: 'em_3' }), { status: 200 });
    expect(await runJobAlerts(new Date(Date.now() + DAY))).toMatchObject({ sent: 3 });
    expect(mails.at(-1)!.text).toContain('Uncertain');
    // A second uncertain send in a row is let go, so nobody gets the same jobs every day.
    await job('Next week', { daysAgo: -2 });
    answer = () => new Response('{}', { status: 503 });
    await runJobAlerts(new Date(Date.now() + 9 * DAY)); await runJobAlerts(new Date(Date.now() + 10 * DAY));
    const { rows } = await admin!.query(`select count(*)::int as n from public.job_alerts where stopped_at is null and last_emailed_at > now() + interval '9 days'`);
    expect(rows[0].n).toBeGreaterThan(0);
  });

  it('picks up after a run that was stopped half way', async () => {
    const email = address();
    await job('Half way');
    await api(email).create({ ...wanted, email });
    await runJobAlerts();
    await admin!.query(`update public.job_alert_emails set status = 'sending' where kind = 'digest'`);
    expect(await runJobAlerts(new Date(Date.now() + DAY))).toMatchObject({ sent: 1 });
    expect(mails.at(-1)!.text).toContain('Half way');
  });

  it('leaves a job published during the run for the next email only', async () => {
    const email = address();
    await job('Before');
    await api(email).create({ ...wanted, email });
    const from = new Date(); await new Promise((resolve) => setTimeout(resolve, 20)); await job('During');
    await runJobAlerts(from);
    expect(mails[0]!.text).toContain('Before'); expect(mails[0]!.text).not.toContain('During');
    await runJobAlerts(new Date(Date.now() + 7 * DAY));
    expect(mails[1]!.text).toContain('During'); expect(mails[1]!.text).not.toContain('Before');
  });

  it('gives the unsubscribe address a key that can only stop', async () => {
    const email = address();
    await job('Any');
    await api(email).create({ ...wanted, email });
    await runJobAlerts();
    const key = /stop\/([A-Za-z0-9_-]{43})/.exec((mails[0] as unknown as { headers: Record<string, string> }).headers['List-Unsubscribe']!)![1]!;
    expect(await api().open({ token: key })).toEqual({ state: 'gone' });
    expect(await api().stopByKey({ token: key })).toEqual({ state: 'stopped' });
    expect(await api().open({ token: tokenIn(mails[0]!) })).toEqual({ state: 'stopped' });
  });

  it('erases the address when stopped, unconfirmed for a week, or a year old', async () => {
    const email = address();
    await api().create({ ...wanted, email });
    const token = tokenIn(mails[0]!);
    await api().start({ token });
    expect(await api().stop({ token })).toEqual({ state: 'stopped' });
    expect(await api().stop({ token })).toEqual({ state: 'stopped' });
    expect(await api().start({ token })).toEqual({ state: 'stopped' });
    expect((await admin!.query(`select 1 from public.job_alerts where email = $1`, [email])).rowCount).toBe(0);
    await api(address()).create({ ...wanted, email: address() });
    const own = address(); await api(own).create({ ...wanted, email: own });
    vi.stubEnv('JOB_ALERTS', 'off');
    expect(await runJobAlerts(new Date(Date.now() + 8 * DAY))).toMatchObject({ off: true, dropped: 1 });
    expect(await runJobAlerts(new Date(Date.now() + 366 * DAY))).toMatchObject({ off: true, dropped: 1 });
    expect((await admin!.query(`select 1 from public.job_alerts where email is not null`)).rowCount).toBe(0);
  });

  it('refuses a made-up key, and the public database roles see nothing', async () => {
    expect(await api().open({ token: 'x'.repeat(43) })).toEqual({ state: 'gone' });
    await expect(api().open({ token: 'short' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const { rows } = await admin!.query(`select r, t, has_table_privilege(r, 'public.' || t, 'select, insert, update, delete') as any from unnest(array['anon','authenticated']) r, unnest(array['job_alerts','job_alert_emails']) t`);
    expect(rows.every((row) => row.any === false)).toBe(true);
    vi.stubEnv('JOB_ALERTS', 'off');
    await expect(api().create({ ...wanted, email: address() })).rejects.toMatchObject({ message: 'ALERT_UNAVAILABLE' });
  });

  it('slows down a flood from one connection', async () => {
    for (let i = 0; i < 20; i += 1) await api().create({ ...wanted, email: address(), website: 'x' });
    await expect(api().create({ ...wanted, email: address() })).rejects.toMatchObject({ message: 'ALERT_TOO_FAST' });
  });

  it('ignores robots that fill in the hidden box', async () => {
    expect(await api().create({ ...wanted, email: address(), website: 'https://spam.example' })).toEqual({ state: 'check' });
    expect(mails).toHaveLength(0);
  });
});
