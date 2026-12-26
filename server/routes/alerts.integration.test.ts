/** PDR-0046 against a real, fully migrated Postgres as `levav_app`. The AI provider is a stub. */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});
import { alertsRouter } from './alerts.js';
import { POLISHES_PER_DAY, lettersRouter } from './letters.js';

type Who = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
const skill = `Zither tuning ${tag}`;
const alerts = (who: Who | null) => alertsRouter.createCaller({ user: who, session: {} });
const letters = (who: Who | null) => lettersRouter.createCaller({ user: who, session: {} });

async function member(key: string): Promise<Who> {
  const email = `al-${key}-${tag}@example.com`;
  const { rows } = await admin!.query(`insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"${key} Banda"}') returning id`, [email]);
  await admin!.query(`update public.users set name = $2 where id = $1`, [rows[0].id, `${key} Banda`]);
  await admin!.query(`insert into public.talents (user_id, name, phone, skills) values ($1, $2, '0977000222', $3)`, [rows[0].id, `${key} Banda`, JSON.stringify([skill])]);
  return { userId: rows[0].id, email, accessLevel: 'standard' };
}
async function job(title: string, by: string, requirements: string | null = null) {
  const { rows } = await admin!.query(
    `insert into public.jobs (title, description, requirements, category, employment_type, work_mode, seniority, province, employer_name, source, source_name, source_url, apply_method, apply_url, skills, status, published_at, expires_at, posted_by_user_id)
     values ($1, 'Tune instruments for the hall.', $2, 'other', 'full_time', 'on_site', 'entry', 'Lusaka', 'Kabwata Hall', 'curated', 'x', 'https://example.com', 'external_url', 'https://example.com', $3, 'open', now(), now() + interval '20 days', $4) returning id`,
    [title, requirements, JSON.stringify([skill]), by]);
  return rows[0].id as string;
}
const letter = 'Kunda Banda\n0977000222\n\nDear Kabwata Hall hiring team,\n\nI am writing to apply for the Tuner role. My skills include zither tuning, and I am ready to start.\n\nYours faithfully,\nKunda Banda';
const reply = (text: string) => vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ letter: text }) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } })));

describe.runIf(enabled)('alerts and letters', () => {
  let me: Who; let other: Who; let first: string; let banned: string;
  beforeAll(async () => {
    me = await member('Kunda'); other = await member('Mutale');
    first = await job('Tuner', me.userId);
    banned = await job('Senior Tuner', me.userId, 'The use of generative AI in your application is strictly prohibited.');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); delete process.env.KIMI_API_KEY; delete process.env.ANTHROPIC_API_KEY; });
  afterAll(async () => { await admin?.end(); });

  it('announces each match once, to that member only', async () => {
    await expect(alerts(null).summary()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    // Two tabs at the same moment.
    const both = await Promise.all([alerts(me).summary(), alerts(me).summary()]);
    expect(both.at(-1)).toMatchObject({ newMatches: 2, requests: 0 });
    const list = await alerts(me).list();
    expect(list.matches).toHaveLength(2);
    expect(list.matches[0]!.reason).toMatchObject({ kind: 'skills' });
    // Someone else cannot clear my alerts.
    await alerts(other).markSeen({ alertIds: list.matches.map((match) => match.alertId) });
    expect((await alerts(me).summary()).newMatches).toBe(2);
    await alerts(me).markSeen({ alertIds: list.matches.map((match) => match.alertId) });
    expect((await alerts(me).summary()).newMatches).toBe(0);
  });

  it('counts a job that opens later, and drops closed and tracked ones', async () => {
    const later = await job('Assistant Tuner', me.userId);
    expect((await alerts(me).summary()).newMatches).toBe(1);
    await admin!.query(`insert into public.job_tracker (user_id, job_id, stage) values ($1, $2, 'applied')`, [me.userId, later]);
    expect((await alerts(me).summary()).newMatches).toBe(0);
    await admin!.query(`update public.jobs set status = 'closed' where id = $1`, [first]);
    expect((await alerts(me).list()).matches.map((match) => match.job.id)).toEqual([banned]);
    await admin!.query(`update public.jobs set status = 'open' where id = $1`, [first]);
  });

  it('stops announcing a job that no longer fits, brings back one removed from My jobs, and clears more than one screenful', async () => {
    const many = await member('Bupe');
    await admin!.query(`insert into public.jobs (title, description, category, employment_type, work_mode, seniority, province, employer_name, source, source_name, source_url, apply_method, apply_url, skills, status, published_at, expires_at, posted_by_user_id)
      select 'Tuner ' || n, 'Tune.', 'other', 'full_time', 'on_site', 'entry', 'Lusaka', 'Kabwata Hall', 'curated', 'x', 'https://example.com', 'external_url', 'https://example.com', $1, 'open', now(), now() + interval '20 days', $2 from generate_series(1, 50) n`, [JSON.stringify([skill]), many.userId]);
    const list = await alerts(many).list();
    expect(list.matches.length).toBeGreaterThan(50);
    expect((await alerts(many).summary()).newMatches).toBe(list.matches.length);
    const one = list.matches[0]!;
    await admin!.query(`insert into public.job_tracker (user_id, job_id, stage, archived_at) values ($1, $2, 'saved', now())`, [many.userId, one.job.id]);
    expect((await alerts(many).list()).matches.map((match) => match.job.id)).toContain(one.job.id);
    await alerts(many).markSeen({ alertIds: list.matches.map((match) => match.alertId) });
    expect((await alerts(many).summary()).newMatches).toBe(0);
    await admin!.query(`update public.talents set skills = '["Beekeeping"]' where user_id = $1`, [many.userId]);
    expect((await alerts(many).list()).matches).toEqual([]);
    await admin!.query(`update public.jobs set status = 'closed' where title like 'Tuner %' and posted_by_user_id = $1`, [many.userId]);
  });

  it('polishes without sending who the member is, and puts it back', async () => {
    process.env.KIMI_API_KEY = 'test';
    const call = reply('[NAME2]\n[CONTACT1]\n\nDear Kabwata Hall hiring team,\n\nZither tuning is what I do best, and I would like to bring it to the Tuner role. I am ready to start.\n\nYours faithfully,\n[NAME2]');
    vi.stubGlobal('fetch', call);
    const { letter: polished } = await letters(me).polish({ jobId: first, letter });
    expect(String(call.mock.calls[0]![1]!.body)).not.toMatch(/Kunda|0977000222/);
    expect(polished.startsWith('Kunda Banda\n0977000222')).toBe(true);
    expect(polished.endsWith('Kunda Banda')).toBe(true);
  });

  it('uses Claude for letters when switched on', async () => {
    process.env.ANTHROPIC_API_KEY = 'test';
    vi.stubEnv('ANTHROPIC_BASE_URL', '');
    vi.stubEnv('LETTER_AI_PROVIDER', 'anthropic');
    const same = letter.replaceAll('Kunda Banda', '[NAME2]').replace('0977000222', '[CONTACT1]');
    const call = vi.fn(async (_url: unknown, _init?: RequestInit) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ letter: same }) }], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 300 } })));
    vi.stubGlobal('fetch', call);
    expect(await letters(me).polishStatus()).toEqual({ available: true, provider: 'anthropic' });
    expect((await letters(me).polish({ jobId: first, letter })).letter).toBe(letter);
    expect(String(call.mock.calls[0]![0])).toBe('https://api.anthropic.com/v1/messages');
    expect(String(call.mock.calls[0]![1]!.body)).not.toMatch(/Kunda|0977000222|temperature/);
    const { rows } = await admin!.query(`select model, cost_micro_usd from public.ai_usage where user_id = $1 and outcome = 'ok' and model like 'claude%'`, [me.userId]);
    expect(rows).toMatchObject([{ model: 'claude-sonnet-5-6', cost_micro_usd: 4800 }]);
  });

  it('refuses invented facts, forbidden employers, and too many tries', async () => {
    process.env.KIMI_API_KEY = 'test';
    vi.stubGlobal('fetch', reply('[NAME2]\n[CONTACT1]\n\nDear team,\n\nI tuned 40 zithers for Steinway last year and I would like to do the same for you in this role.\n\nYours faithfully,\n[NAME2]'));
    await expect(letters(me).polish({ jobId: first, letter })).rejects.toMatchObject({ message: 'LETTER_NOT_FAITHFUL' });
    // Word for word is always faithful, kwacha amounts and all.
    const paid = letter.replace('and I am ready', 'I managed K5000 a day, and I am ready');
    vi.stubGlobal('fetch', reply(paid.replaceAll('Kunda Banda', '[NAME2]').replace('0977000222', '[CONTACT1]')));
    expect((await letters(me).polish({ jobId: first, letter: paid })).letter).toBe(paid);
    const quiet = reply('x'); vi.stubGlobal('fetch', quiet);
    await expect(letters(me).polish({ jobId: banned, letter })).rejects.toMatchObject({ message: 'LETTER_AI_FORBIDDEN' });
    expect(quiet).not.toHaveBeenCalled();
    await admin!.query(`insert into public.ai_usage (user_id, feature, outcome, model) select $1, 'cover_letter', 'started', 'x' from generate_series(1, $2)`, [me.userId, POLISHES_PER_DAY]);
    await expect(letters(me).polish({ jobId: first, letter })).rejects.toMatchObject({ message: 'LETTER_LIMIT' });
    delete process.env.KIMI_API_KEY;
    await expect(letters(me).polish({ jobId: first, letter })).rejects.toMatchObject({ message: 'AI_UNAVAILABLE' });
  });
});
