/** PDR-0071 against a fully migrated Postgres as `levav_app`, with a stand-in AI provider. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});
import { jobsRouter } from './jobs.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const as = (who: Person | null) => jobsRouter.createCaller({ user: who as Person, session: {} } as never);
const code = (run: Promise<unknown>) => run.then(() => null, (e: { message: string }) => e.message);
async function person(adult = true, profile = true): Promise<Person> {
  const email = `${adult ? '' : 'unconfirmed-'}ai-match-${randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  const userId = rows[0]!.id;
  if (profile) {
    const made = await admin!.query<{ id: string }>(`insert into talents (user_id, name, province, seniority, skills) values ($1, 'Mutinta Phiri', 'Lusaka', 'mid', '["Reconciliation"]') returning id`, [userId]);
    await admin!.query(`insert into talent_experience (talent_id, title, organisation_name, start_year, is_current, description) values ($1, 'Accounts Clerk', 'Kabwata Traders', 2021, true, 'Reconcile three bank accounts every week')`, [made.rows[0]!.id]);
  }
  return { userId, email, accessLevel: 'standard' };
}
let poster: Person;
async function job(title: string, requirements: string, skills: string[] = []) {
  const { rows } = await admin!.query<{ id: string }>(`insert into jobs (source, posted_by_user_id, employer_name, title, description, requirements, category, skills, employment_type, work_mode, seniority, province, apply_method, apply_url, source_name, source_url, status, expires_at, published_at)
    values ('curated', $1, 'Kafue Water', $2, 'A real vacancy for testing.', $3, 'accounting-finance', $4::jsonb, 'full_time', 'on_site', 'mid', 'Lusaka', 'external_url', 'https://example.com/a', 'Test', $5, 'open', now() + interval '30 days', now()) returning id`,
  [poster.userId, title, requirements, JSON.stringify(skills), `https://example.com/${randomUUID()}`]);
  return rows[0]!.id;
}
let status = 200;
/** Picks the bookkeeper's job and nothing else, whatever its number in the list. */
const provider = vi.fn(async (_url: string, init: { body: string }) => {
  const { jobs } = JSON.parse(JSON.parse(init.body).messages[0].content) as { jobs: { n: number; title: string }[] };
  const picks = jobs.filter((one) => one.title === 'Bookkeeper').map(({ n }) => ({ n, fit: 'strong', cv: 'Reconcile three bank accounts', job: 'Prepare bank reconciliations', check: 'ZICA registration' }));
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ picks }) }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 } }), { status });
});

describe.runIf(enabled)('matches read by AI (database)', () => {
  const clear = () => admin!.query(`set session_replication_role = replica; delete from ai_usage where model like 'claude-%'; set session_replication_role = default`);
  let book: string;
  let words: string;
  beforeAll(async () => {
    poster = await person(true, false);
    await admin!.query(`update jobs set status = 'closed' where status = 'open'`);
    book = await job('Bookkeeper', '- Prepare bank reconciliations\n- ZICA registration');
    words = await job('Warehouse Hand', '- Lift boxes', ['Reconciliation']);
  });
  beforeEach(async () => { status = 200; provider.mockClear(); vi.stubGlobal('fetch', provider); vi.stubEnv('MATCH_AI', 'on'); vi.stubEnv('ANTHROPIC_API_KEY', 'test'); vi.stubEnv('ANTHROPIC_BASE_URL', ''); await clear(); });
  afterEach(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await clear(); });
  afterAll(async () => { await admin?.end(); });

  it('sends nothing until the member agrees, then reads each job once and lets the reading decide', async () => {
    const me = await person();
    // On words alone, the shared skill brings the wrong job and misses the right one.
    expect((await as(me).myMatches()).matches.map((match) => match.job.id)).toEqual([words]);
    expect(await as(me).aiMatchStatus()).toEqual({ available: true, on: false, unread: 0 });
    expect(await code(as(me).aiMatchRead())).toBe('MATCH_CONSENT');
    expect(provider).not.toHaveBeenCalled();

    await as(me).aiMatchChoose({ on: true, terms: 1 });
    expect(await as(me).aiMatchStatus()).toEqual({ available: true, on: true, unread: 2 });
    expect(await as(me).aiMatchRead()).toEqual({ read: 2, left: 0 });
    const { matches } = await as(me).myMatches();
    expect(matches.map((match) => match.job.id)).toEqual([book]);
    expect(matches[0]!.reasons[0]).toEqual({ kind: 'read', fit: 'strong', cv: 'Reconcile three bank accounts', job: 'Prepare bank reconciliations' });
    expect(matches[0]!.notes[0]).toEqual({ kind: 'check', words: 'ZICA registration' });
    expect(provider.mock.calls.map(([, init]) => init.body).join()).not.toMatch(/Mutinta|Phiri|Kabwata/);
    expect(await as(me).aiMatchRead()).toEqual({ read: 0, left: 0 });
    expect(provider).toHaveBeenCalledTimes(1);

    // A changed profile is read afresh; the old reading is not shown for it.
    await admin!.query(`update talents set skills = '["Payroll"]' where user_id = $1`, [me.userId]);
    expect((await as(me).aiMatchStatus()).unread).toBe(2);
    expect((await as(me).myMatches()).matches).toEqual([]);
    await as(me).aiMatchRead();
    expect((await as(me).myMatches()).matches).toHaveLength(1);

    // A changed advert is read again, and its old quote is gone at once.
    await admin!.query(`update jobs set requirements = '- CPA and ten years of audit' where id = $1`, [book]);
    expect((await as(me).aiMatchStatus()).unread).toBe(1);
    expect(JSON.stringify(await as(me).myMatches())).not.toContain('bank reconciliations');
    await admin!.query(`update jobs set requirements = $2 where id = $1`, [book, '- Prepare bank reconciliations\n- ZICA registration']);

    // Switched off for everyone: the old reading goes at once, and words decide again. Payroll alone matches neither job.
    expect((await as(me).myMatches()).matches.map((match) => match.job.id)).toEqual([book]);
    vi.stubEnv('MATCH_AI', '');
    expect(await as(me).aiMatchStatus()).toMatchObject({ available: false, on: true });
    expect((await as(me).myMatches()).matches).toEqual([]);
    await as(me).aiMatchChoose({ on: false });
    expect((await admin!.query('select 1 from job_readings where user_id = $1 and cv_words is not null', [me.userId])).rowCount).toBe(0);
    expect(await as(me).aiMatchStatus()).toMatchObject({ on: false, unread: 0 });
    expect(await code(as(me).aiMatchRead())).toBe('MATCH_CONSENT');
    expect((await as(me).myMatches()).matches).toEqual([]);
  });

  it('keeps matching on words when the AI fails, and stores nothing', async () => {
    const me = await person();
    await as(me).aiMatchChoose({ on: true, terms: 1 });
    status = 500;
    expect(await code(as(me).aiMatchRead())).toBe('MATCH_FAILED');
    expect((await as(me).myMatches()).matches.map((match) => match.job.id)).toEqual([words]);
    expect((await admin!.query('select 1 from job_readings where user_id = $1', [me.userId])).rowCount).toBe(0);
  });

  it('is for adults with a profile, and never shows one member another’s readings', async () => {
    const [young, me, other, empty] = [await person(false), await person(), await person(), await person(true, false)];
    expect(await code(as(young).aiMatchChoose({ on: true, terms: 1 }))).toBe('AGE_CONFIRMATION_REQUIRED');
    expect(await code(as(null).aiMatchStatus())).not.toBeNull();
    expect((await as(empty).aiMatchStatus()).available).toBe(false);
    await as(me).aiMatchChoose({ on: true, terms: 1 });
    await as(me).aiMatchRead();
    await as(other).aiMatchChoose({ on: true, terms: 1 });
    expect((await as(other).aiMatchStatus()).unread).toBe(2);
    expect((await as(other).myMatches()).matches.map((match) => match.job.id)).toEqual([words]);
  });

  it('keeps nothing when they turn it off while the jobs are being read', async () => {
    const me = await person();
    await as(me).aiMatchChoose({ on: true, terms: 1 });
    provider.mockImplementationOnce(async (url, init) => { await as(me).aiMatchChoose({ on: false }); return provider(url, init); });
    expect(await as(me).aiMatchRead()).toEqual({ read: 0, left: 0 });
    expect((await admin!.query('select 1 from job_readings where user_id = $1', [me.userId])).rowCount).toBe(0);
  });

  it('opens to admins first, when its switch says so', async () => {
    const me = await person();
    for (const mode of ['', 'yes', 'admin']) {
      vi.stubEnv('MATCH_AI', mode);
      expect((await as(me).aiMatchStatus()).available).toBe(false);
      expect(await code(as(me).aiMatchChoose({ on: true, terms: 1 }))).toBe('AI_UNAVAILABLE');
    }
    expect((await as({ ...me, accessLevel: 'admin' } as never).aiMatchStatus()).available).toBe(true);
  });

  it('reads once when two requests arrive together', async () => {
    const me = await person();
    await as(me).aiMatchChoose({ on: true, terms: 1 });
    const results = await Promise.all([code(as(me).aiMatchRead()), code(as(me).aiMatchRead())]);
    expect(results.every((result) => result === null || result === 'MATCH_BUSY')).toBe(true);
    expect(provider).toHaveBeenCalledTimes(1);
  });
});
