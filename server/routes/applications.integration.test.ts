/** PDR-0052 against a real, fully migrated Postgres as `levav_app`. The email provider is a stub: nothing is ever sent. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});
const viewer = vi.hoisted(() => ({ user: null as unknown }));
vi.mock('../context.js', () => ({ createContext: async () => ({ user: viewer.user, session: {} }) }));
import { app } from '../app.js';
import { SENDS_PER_DAY } from '../lib/applications/service.js';
import { applicationsRouter } from './applications.js';

type Who = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
const api = (who: Who | null) => applicationsRouter.createCaller({ user: who, session: {} });

async function member(key: string, vetting = 'vetted'): Promise<Who> {
  const email = `ap-${key.toLowerCase()}-${tag}@example.com`;
  const { rows } = await admin!.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ name: `${key} Banda` })]);
  await admin!.query(`insert into public.talents (user_id, name, phone, skills, vetting_status) values ($1, $2, '0977000222', '["Stock control"]', $3)`, [rows[0].id, `${key} Banda`, vetting]);
  return { userId: rows[0].id, email, accessLevel: 'standard' };
}
async function job(by: string, over: { title?: string; method?: string; requirements?: string; open?: boolean } = {}) {
  const url = over.method === 'external_url';
  const { rows } = await admin!.query(
    `insert into public.jobs (title, description, requirements, category, employment_type, work_mode, seniority, province, employer_name, source, source_name, source_url, apply_method, apply_url, apply_email, skills, status, published_at, expires_at, posted_by_user_id)
     values ($7, 'Keep the stock records.', $2, 'other', 'full_time', 'on_site', 'entry', 'Lusaka', 'Kabwata Hardware', 'curated', 'x', 'https://example.com', $3, $4, $5, '[]', $6, now(), now() + interval '20 days', $1) returning id`,
    [by, over.requirements ?? null, over.method ?? 'email', url ? 'https://example.com' : null, url ? null : 'jobs@employer.example', over.open === false ? 'closed' : 'open', over.title ?? `Stores Clerk ${crypto.randomUUID().slice(0, 8)}`]);
  return rows[0].id as string;
}
const letter = 'Dear Kabwata Hardware hiring team,\n\nI am writing to apply for the Stores Clerk role. I have kept stock records for three years.\n\nYours faithfully,\nKunda Banda';
const subject = 'Application for Stores Clerk: Kunda Banda';
const answer = (status = 200, body: unknown = { id: 'em_1' }) => {
  const stub = vi.fn(async (_url: unknown, _init?: RequestInit) => { await new Promise((r) => setTimeout(r, 20)); return new Response(JSON.stringify(body), { status }); });
  vi.stubGlobal('fetch', stub);
  return stub;
};
const row = async (who: Who, jobId: string) => (await admin!.query(`select * from public.application_emails where user_id = $1 and job_id = $2`, [who.userId, jobId])).rows[0];
const stage = async (who: Who, jobId: string) => (await admin!.query(`select stage from public.job_tracker where user_id = $1 and job_id = $2`, [who.userId, jobId])).rows[0]?.stage;

describe.runIf(enabled)('one-tap sending', () => {
  let me: Who; let other: Who; let unchecked: Who;
  beforeAll(async () => { me = await member('Kunda'); other = await member('Mutale'); unchecked = await member('Chola', 'pending'); });
  beforeEach(async () => { vi.stubEnv('RESEND_API_KEY', 're_test'); vi.stubEnv('APPLICATION_SENDING', 'on'); vi.spyOn(console, 'log').mockImplementation(() => {}); await admin!.query('delete from public.application_emails'); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); });
  afterAll(async () => { await admin?.end(); });

  it('sends one email with the letter and the CV, and records it', async () => {
    const id = await job(me.userId); const stub = answer();
    await expect(api(me).send({ jobId: id, subject, letter })).resolves.toEqual({ status: 'sent' });
    const init = stub.mock.calls[0]![1]!; const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ to: ['jobs@employer.example'], reply_to: me.email, subject, from: '"Kunda Banda via Levav" <applications@levavtalent.com>' });
    expect(Buffer.from(body.attachments[0].content, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    expect(await row(me, id)).toMatchObject({ status: 'sent', provider_id: 'em_1', letter });
    expect(await stage(me, id)).toBe('applied');
    expect((await api(me).list())[0]).toMatchObject({ jobId: id, status: 'sent', letter });
    expect(await api(other).list()).toEqual([]);
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_ALREADY_SENT' });
    expect(stub).toHaveBeenCalledTimes(1);
  });

  it('sends once when the button is pressed many times at once', async () => {
    const id = await job(me.userId); const stub = answer();
    const all = await Promise.allSettled(Array.from({ length: 6 }, () => api(me).send({ jobId: id, subject, letter })));
    expect(all.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    expect(stub).toHaveBeenCalledTimes(1);
  });

  it('refuses people and jobs it is not for, and sends nothing', async () => {
    const stub = answer(); const id = await job(me.userId);
    await expect(api(null).send({ jobId: id, subject, letter })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(api(unchecked).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'VETTING_REQUIRED' });
    await admin!.query('delete from public.age_confirmations where user_id = $1', [other.userId]);
    await expect(api(other).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'AGE_CONFIRMATION_REQUIRED' });
    await admin!.query('insert into public.age_confirmations (user_id) values ($1)', [other.userId]);
    for (const over of [{ method: 'external_url' }, { requirements: 'Submit CV, cover letter and academic certificates by email' }]) {
      await expect(api(me).send({ jobId: await job(me.userId, over), subject, letter })).rejects.toMatchObject({ message: 'SEND_NOT_FOR_THIS_JOB' });
    }
    await expect(api(me).send({ jobId: await job(me.userId, { open: false }), subject, letter })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(api(me).send({ jobId: id, subject: 'Hello\nBcc: x@y.z', letter })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(api(me).send({ jobId: id, subject, letter, to: 'x@y.z' } as never)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    vi.stubEnv('APPLICATION_EMAIL_STOP', 'employer.example');
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NOT_FOR_THIS_JOB' });
    vi.stubEnv('RESEND_API_KEY', '');
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_UNAVAILABLE' });
    expect((await api(me).status()).available).toBe(false);
    expect(stub).not.toHaveBeenCalled();
  });

  it('never moves a job the member is already interviewing for', async () => {
    const stub = answer(); const id = await job(me.userId);
    await admin!.query(`insert into public.job_tracker (user_id, job_id, stage) values ($1, $2, 'interviewing')`, [me.userId, id]);
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_ALREADY_APPLIED' });
    expect(stub).not.toHaveBeenCalled(); expect(await stage(me, id)).toBe('interviewing');
  });

  it('after a clear refusal, a new try is a new email; after silence, it repeats the same one', async () => {
    const id = await job(me.userId);
    answer(422, { name: 'validation_error' });
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_FAILED' });
    expect(await stage(me, id)).toBeUndefined();
    const silent = answer(500, { name: 'api_error' });
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NO_ANSWER' });
    const again = answer();
    await api(me).send({ jobId: id, subject: 'A different subject', letter: `${letter} Changed.` });
    const [first, second] = [silent.mock.calls[0]![1]!, again.mock.calls[0]![1]!];
    expect((second.headers as Record<string, string>)['Idempotency-Key']).toBe((first.headers as Record<string, string>)['Idempotency-Key']);
    expect((first.headers as Record<string, string>)['Idempotency-Key']).toMatch(/\/2$/);
    // Byte for byte, or the provider would treat it as another email.
    expect(second.body).toBe(first.body);
    expect(await row(me, id)).toMatchObject({ status: 'sent', subject, letter });
  });

  it('a refusal while repeating stays uncertain, and an old uncertain one is never repeated', async () => {
    const id = await job(me.userId);
    answer(500, {}); await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NO_ANSWER' });
    answer(429, { name: 'rate_limit_exceeded' }); await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NO_ANSWER' });
    expect((await row(me, id)).status).toBe('unknown');
    await admin!.query(`update public.application_emails set attempted_at = now() - interval '24 hours'`);
    const stub = answer();
    expect((await api(me).review({ jobIds: [id] }))[0]).toMatchObject({ oneTap: 'too_late', status: 'unknown' });
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_UNCERTAIN' });
    expect(stub).not.toHaveBeenCalled();
  });

  it('a send that stopped half way can be repeated only once it is no longer running', async () => {
    const id = await job(me.userId); const stub = answer();
    await admin!.query(`insert into public.application_emails (user_id, job_id, job_title, employer_name, to_email, reply_to, subject, letter, cv) select $1, $2, 'Stores Clerk', 'Kabwata Hardware', 'jobs@employer.example', $3, $4, $5, cv from (values ($6::jsonb)) as v(cv)`,
      [me.userId, id, me.email, subject, letter, JSON.stringify({ name: 'Kunda Banda', headline: null, location: null, phone: null, email: me.email, summary: null, skills: [], languages: [], experience: [], education: [], checked: true })]);
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_IN_PROGRESS' });
    await admin!.query(`update public.application_emails set attempted_at = now() - interval '5 minutes'`);
    expect((await api(me).review({ jobIds: [id] }))[0]).toMatchObject({ status: 'unknown', oneTap: 'yes' });
    await api(me).send({ jobId: id, subject, letter });
    expect(stub).toHaveBeenCalledTimes(1);
  });

  it('holds the member limit and the shared limit, even for sends at the same moment', async () => {
    const jobsForMe = await Promise.all(Array.from({ length: SENDS_PER_DAY + 3 }, () => job(me.userId))); const stub = answer();
    const all = await Promise.allSettled(jobsForMe.map((jobId) => api(me).send({ jobId, subject, letter })));
    expect(all.filter((one) => one.status === 'fulfilled')).toHaveLength(SENDS_PER_DAY);
    expect(stub).toHaveBeenCalledTimes(SENDS_PER_DAY);
    expect((await api(me).status()).left).toBe(0);
    vi.stubEnv('APPLICATION_EMAILS_PER_DAY', String(SENDS_PER_DAY + 1));
    await api(other).send({ jobId: jobsForMe[0]!, subject, letter });
    await expect(api(other).send({ jobId: jobsForMe[1]!, subject, letter })).rejects.toMatchObject({ message: 'SEND_BUSY' });
  });

  it('gives a member their own CV and nobody else’s', async () => {
    viewer.user = null; expect((await app.request('/api/my-cv')).status).toBe(404);
    viewer.user = me;
    const reply = await app.request('/api/my-cv?download=1&userId=' + other.userId);
    expect(reply.status).toBe(200);
    expect(Object.fromEntries(reply.headers)).toMatchObject({ 'content-type': 'application/pdf', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="Kunda-Banda-CV.pdf"' });
    expect(Buffer.from(await reply.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('shows employers’ addresses only to members who may send', async () => {
    const id = await job(me.userId);
    expect((await api(me).review({ jobIds: [id] }))[0]).toMatchObject({ applyEmail: 'jobs@employer.example', repeats: null });
    await expect(api(unchecked).review({ jobIds: [id] })).rejects.toMatchObject({ message: 'VETTING_REQUIRED' });
    await admin!.query('delete from public.age_confirmations where user_id = $1', [other.userId]);
    await expect(api(other).review({ jobIds: [id] })).rejects.toMatchObject({ message: 'AGE_CONFIRMATION_REQUIRED' });
    await admin!.query('insert into public.age_confirmations (user_id) values ($1)', [other.userId]);
    vi.stubEnv('APPLICATION_SENDING', 'off');
    await expect(api(me).review({ jobIds: [id] })).rejects.toMatchObject({ message: 'SEND_UNAVAILABLE' });
  });

  it('an uncertain send stays in view, shows what would be repeated, and can be settled after the job closes', async () => {
    const id = await job(me.userId);
    answer(500, {}); await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NO_ANSWER' });
    expect(await stage(me, id)).toBe('saved');
    expect((await api(me).review({ jobIds: [id] }))[0]).toMatchObject({ status: 'unknown', repeats: { subject, letter } });
    await admin!.query(`update public.jobs set status = 'closed' where id = $1`, [id]);
    expect((await api(me).review({ jobIds: [id] }))[0]).toMatchObject({ oneTap: 'yes' });
    // Not if the employer has said stop since, and not if the member has applied another way.
    const none = answer(); vi.stubEnv('APPLICATION_EMAIL_STOP', 'employer.example');
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_NOT_FOR_THIS_JOB' });
    vi.stubEnv('APPLICATION_EMAIL_STOP', '');
    await admin!.query(`update public.job_tracker set stage = 'applied' where job_id = $1`, [id]);
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_ALREADY_APPLIED' });
    await admin!.query(`update public.job_tracker set stage = 'saved' where job_id = $1`, [id]);
    expect(none).not.toHaveBeenCalled();
    answer(); await api(me).send({ jobId: id, subject, letter });
    expect(await stage(me, id)).toBe('applied');
  });

  it('sends one application when the same advert is listed twice, and stops after five refusals', async () => {
    const [first, twin] = [await job(me.userId, { title: 'Till Operator' }), await job(me.userId, { title: 'till operator ' })];
    const stub = answer(); await api(me).send({ jobId: first, subject, letter });
    await expect(api(me).send({ jobId: twin, subject, letter })).rejects.toMatchObject({ message: 'SEND_SAME_ADVERT' });
    expect(stub).toHaveBeenCalledTimes(1);
    const id = await job(me.userId); const refused = answer(422, { name: 'validation_error' });
    for (let i = 0; i < 5; i += 1) await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_FAILED' });
    await expect(api(me).send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_TOO_MANY_TRIES' });
    expect(refused).toHaveBeenCalledTimes(5);
    // A full mailbox at the provider is not the job's fault.
    const full = await job(me.userId); answer(429, { name: 'daily_quota_exceeded' });
    for (let i = 0; i < 6; i += 1) await expect(api(me).send({ jobId: full, subject, letter })).rejects.toMatchObject({ message: 'SEND_BUSY' });
    answer(); await expect(api(me).send({ jobId: full, subject, letter })).resolves.toEqual({ status: 'sent' });
  });

  it('keeps the member’s record when a job is deleted, and drops characters that are not text', async () => {
    const id = await job(me.userId); answer();
    await api(me).send({ jobId: id, subject: 'Clerk\u202e role', letter: `${letter}\u0000` });
    await admin!.query('delete from public.job_tracker where job_id = $1', [id]);
    await admin!.query('delete from public.jobs where id = $1', [id]);
    expect((await api(me).list())[0]).toMatchObject({ jobId: null, employerName: 'Kabwata Hardware', subject: 'Clerk role', letter });
  });

  it('the table is closed to everyone but the server', async () => {
    const { rows } = await admin!.query(`select grantee, string_agg(privilege_type, ',' order by privilege_type) p from information_schema.role_table_grants where table_name = 'application_emails' and grantee in ('anon','authenticated','levav_app') group by 1`);
    expect(rows).toEqual([{ grantee: 'levav_app', p: 'INSERT,SELECT,UPDATE' }]);
  });

  it('stays closed until it is opened, while an admin can send a test to themselves only', async () => {
    vi.stubEnv('APPLICATION_SENDING', '');
    const stub = answer(); const id = await job(me.userId);
    const boss = applicationsRouter.createCaller({ user: { ...me, accessLevel: 'admin' }, session: {} });
    await expect(boss.send({ jobId: id, subject, letter })).rejects.toMatchObject({ message: 'SEND_UNAVAILABLE' });
    await expect(boss.review({ jobIds: [id] })).rejects.toMatchObject({ message: 'SEND_UNAVAILABLE' });
    expect((await api(me).status()).available).toBe(false);
    await expect(api(me).adminTest()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(api(me).adminStatus()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(stub).not.toHaveBeenCalled();
    expect(await boss.adminStatus()).toEqual({ ready: true, open: false });
    expect(await boss.adminTest()).toEqual({ to: me.email });
    const body = JSON.parse(String(stub.mock.calls[0]![1]!.body));
    expect(body).toMatchObject({ to: [me.email], reply_to: me.email });
    expect(body.attachments).toHaveLength(2);
    expect(await row(me, id)).toBeUndefined();
    answer(500, {});
    await expect(boss.adminTest()).rejects.toMatchObject({ message: 'SEND_NO_ANSWER' });
    answer(403, { name: 'invalid_from_address' });
    await expect(boss.adminTest()).rejects.toMatchObject({ message: 'SEND_FAILED' });
  });
});
