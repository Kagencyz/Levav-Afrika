/** Levav 28 practice weeks against a fully migrated Postgres as `levav_app`, with a stand-in AI provider. */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { WEEKS_PER_DAY } from '../lib/levav28/week.js';
import { LEVAV28_CALLS_PER_DAY, levav28Router } from './levav28.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;
const as = (who: Person | null) => levav28Router.createCaller({ user: who as Person, session: {} } as never);

async function person(adult = true): Promise<Person> {
  const email = `${adult ? '' : 'unconfirmed-'}l28-week-${randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  return { userId: rows[0]!.id, email, accessLevel: 'standard' };
}

const setting = {
  status: 'ok', roleTitle: 'Tailor', title: 'School uniform week in Chilenje',
  context: 'You sew at a small workshop in Chilenje. A school order of forty uniforms is due on Friday.',
  people: [
    { name: 'Bwalya', role: 'Workshop owner', relationship: 'superior' },
    { name: 'Natasha', role: 'Fellow tailor', relationship: 'peer' },
    { name: 'Tembo', role: 'School buyer', relationship: 'client' },
  ],
};
const dayReply = {
  from: 'Natasha',
  stimulus: 'The order sheet says forty shirts, but you count thirty-six cut pieces. Bwalya wants the number before lunch.',
  sound: 'Count the pieces again against the sheet, find where four went, and note it.',
  partial: 'Tell Bwalya that four pieces are missing and ask what she would like next.',
  unsound: 'Change the order sheet to thirty-six so that it matches the pieces today.',
};
let status = 200;
const provider = vi.fn(async (_url: string, init: { body: string }) => {
  const system = JSON.parse(init.body).messages[0].content as string;
  const reply = system.startsWith('You set up') ? setting
    : system.startsWith('You check') ? { couldInjure: false, statesRule: false, mismatched: [], reason: '' } : dayReply;
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }], usage: { prompt_tokens: 100, completion_tokens: 50 } }), { status });
});
const intake = { work: 'I sew school uniforms and dresses at home', goal: 'Run my own shop', seniority: 'doing', consent: true } as const;
const code = (run: Promise<unknown>) => run.then(() => null, (e: { message: string }) => e.message);

describe.runIf(enabled)('Levav 28 practice weeks (database)', () => {
  beforeEach(() => {
    status = 200;
    provider.mockClear();
    vi.stubGlobal('fetch', provider);
    vi.stubEnv('KIMI_API_KEY', 'test-key');
    vi.stubEnv('LEVAV28_GENERATION', 'on');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  afterAll(async () => { await admin?.end(); await app?.end(); });

  it('runs a generated week from the person’s own words to the end', async () => {
    const me = await person();
    let week = await as(me).setUp(intake);
    expect(week).toMatchObject({ source: 'generated', roleTitle: 'Tailor', days: [], finished: false });
    for (let day = 1; day <= 5; day += 1) {
      week = await as(me).openDay({ weekId: week.id });
      expect(week.days).toHaveLength(day);
      expect(JSON.stringify(week)).not.toMatch(/outcome|kpi|unsound|dimension/);
      week = await as(me).answer({ weekId: week.id, day, optionId: week.days[day - 1]!.options[0]!.id });
      expect(week.days[day - 1]!.answer?.feedback.length).toBeGreaterThan(20);
    }
    expect(week.finished).toBe(true);
    expect((await as(me).current()).week).toEqual(week);
    const { rows } = await admin!.query(`select outcome, count(*)::int n, sum(cost_micro_usd)::int cost from ai_usage where user_id = $1 group by 1 order by 1`, [me.userId]);
    expect(rows).toEqual([{ outcome: 'started', n: 6, cost: 0 }, { outcome: 'ok', n: 6, cost: expect.any(Number) }].sort((a, b) => rows.findIndex((r) => r.outcome === a.outcome) - rows.findIndex((r) => r.outcome === b.outcome)));
  });

  it('builds a week from the profile without asking again, and sends no name, employer or pay', async () => {
    const me = await person();
    expect((await as(me).current()).profile).toBeNull();
    expect(await code(as(me).setUp({ consent: true }))).toBe('LEVAV28_WORK_REQUIRED');
    const { rows } = await admin!.query<{ id: string }>(
      `insert into talents (user_id, name, headline, bio, province, seniority, skills, expected_pay_min, phone) values ($1, 'Mutinta Zulu', 'Mutinta Zulu, accountant at Secret Employer, MZULU@SECRET.CO.ZM', 'Private story', 'Copperbelt', 'mid', $2, 7654, '+260977123456') returning id`,
      [me.userId, JSON.stringify(['Payroll'])]);
    await admin!.query(`insert into talent_experience (talent_id, title, organisation_name, start_year, is_current) values ($1, 'Accounts clerk, Secret Employer', 'Secret Employer Ltd', 2020, true)`, [rows[0]!.id]);
    const { profile } = await as(me).current();
    expect(profile).toEqual({ version: expect.any(String), headline: 'accountant, [email removed]', jobTitles: ['Accounts clerk'], skills: ['Payroll'], province: 'Copperbelt', seniority: 'doing' });
    // Only what the page showed may be sent.
    expect(await code(as(me).setUp({ consent: true }))).toBe('LEVAV28_PROFILE_CHANGED');
    await admin!.query(`update talents set skills = '["Payroll","Added later"]' where user_id = $1`, [me.userId]);
    expect(await code(as(me).setUp({ profileVersion: profile!.version, consent: true }))).toBe('LEVAV28_PROFILE_CHANGED');
    expect(provider).not.toHaveBeenCalled();
    const { version } = (await as(me).current()).profile!;
    expect(await as(me).setUp({ profileVersion: version, consent: true })).toMatchObject({ source: 'generated', days: [] });
    const sent = provider.mock.calls[0]![1].body;
    expect(sent).toContain('Accounts clerk');
    expect(sent).not.toMatch(/Mutinta|Zulu|Secret Employer|Private story|7654|977123456|MZULU/);
  });

  it('draws different situations across weeks', async () => {
    const me = await person();
    for (let w = 0; w < 2; w += 1) {
      let week = await as(me).setUp(intake);
      for (let day = 1; day <= 5; day += 1) {
        week = await as(me).openDay({ weekId: week.id });
        week = await as(me).answer({ weekId: week.id, day, optionId: 'option_1' });
      }
    }
    const { rows } = await admin!.query(`select count(distinct content->>'kpi')::int n from levav28_week_days where user_id = $1`, [me.userId]);
    expect(rows[0].n).toBe(10);
  });

  it('writes no evidence and no domain event', async () => {
    const me = await person();
    const week = await as(me).startReadyMade({ level: 'stores_supervisor' });
    const open = await as(me).openDay({ weekId: week.id });
    await as(me).answer({ weekId: week.id, day: 1, optionId: open.days[0]!.options[0]!.id });
    const { rows } = await admin!.query(`select (select count(*) from evidence_nodes where subject_user_id = $1)::int e, (select count(*) from domain_events where event_type like 'levav28%' and payload::text like '%' || $1 || '%')::int d`, [me.userId]);
    expect(rows[0]).toEqual({ e: 0, d: 0 });
  });

  it('stores no copy of the typed text', async () => {
    const me = await person();
    await as(me).setUp({ ...intake, work: 'I repair purple umbrellas near the bus station' });
    const { rows } = await admin!.query('select setting::text s, consent_version from levav28_weeks where user_id = $1', [me.userId]);
    expect(rows[0].s).not.toContain('purple');
    expect(rows[0].consent_version).toBe('levav28.consent.v2');
  });

  it('runs a ready-made week with no AI configured', async () => {
    vi.stubEnv('KIMI_API_KEY', '');
    const me = await person();
    expect((await as(me).current()).aiAvailable).toBe(false);
    expect(await code(as(me).setUp(intake))).toBe('AI_UNAVAILABLE');
    const week = await as(me).startReadyMade({ level: 'accounting_manager' });
    expect((await as(me).openDay({ weekId: week.id })).days).toHaveLength(1);
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps one person’s week from another, in the route and in the database', async () => {
    const [me, other] = [await person(), await person()];
    const week = await as(me).startReadyMade({ level: 'staff_accountant' });
    const open = await as(me).openDay({ weekId: week.id });
    expect(await code(as(other).openDay({ weekId: week.id }))).toBe('LEVAV28_WEEK_NOT_FOUND');
    expect(await code(as(other).answer({ weekId: week.id, day: 1, optionId: open.days[0]!.options[0]!.id }))).toBe('LEVAV28_ANSWER_NOT_FOUND');
    expect((await app!.query('select 1 from levav28_weeks')).rowCount).toBe(0);
    await expect(app!.query(`insert into levav28_weeks (user_id, source, pack_id, seniority, setting) values ($1, 'scripted', 'x', 'doing', '{}')`, [me.userId])).rejects.toThrow(/row-level security/);
  });

  it('takes one answer per day and opens no day early', async () => {
    const me = await person();
    const week = await as(me).startReadyMade({ level: 'stores_manager' });
    expect(await code(as(me).answer({ weekId: week.id, day: 1, optionId: 'option_1' }))).toBe('LEVAV28_ANSWER_NOT_FOUND');
    await as(me).openDay({ weekId: week.id });
    expect((await as(me).openDay({ weekId: week.id })).days).toHaveLength(1);
    expect(await code(as(me).answer({ weekId: week.id, day: 1, optionId: 'nope' }))).toBe('LEVAV28_ANSWER_NOT_FOUND');
    const tries = await Promise.all([1, 2].map((n) => code(as(me).answer({ weekId: week.id, day: 1, optionId: `option_${n}` }))));
    expect(tries.sort()).toEqual(['LEVAV28_ALREADY_ANSWERED', null].sort());
  });

  it('lets one day stand when two requests open it together', async () => {
    const me = await person();
    const week = await as(me).setUp(intake);
    const [a, b] = await Promise.all([as(me).openDay({ weekId: week.id }), as(me).openDay({ weekId: week.id })]);
    expect(a).toEqual(b);
  });

  it('keeps generated weeks closed until their own switch is on, even with an AI key', async () => {
    vi.stubEnv('LEVAV28_GENERATION', '');
    const me = await person();
    expect((await as(me).current()).aiAvailable).toBe(false);
    expect(await code(as(me).setUp(intake))).toBe('AI_UNAVAILABLE');
    expect(provider).not.toHaveBeenCalled();
  });

  it('holds both limits when requests arrive together', async () => {
    const me = await person();
    const setUps = await Promise.all(Array.from({ length: LEVAV28_CALLS_PER_DAY + 8 }, () => code(as(me).setUp(intake))));
    expect(provider).toHaveBeenCalledTimes(LEVAV28_CALLS_PER_DAY);
    expect(setUps.filter((x) => x === null)).toHaveLength(WEEKS_PER_DAY);
    provider.mockClear();
    expect(await code(as(me).setUp(intake))).toBe('LEVAV28_WEEK_LIMIT');
    expect(provider).not.toHaveBeenCalled();
    expect(await code(as(me).startReadyMade({ level: 'stores_manager' }))).toBe('LEVAV28_WEEK_LIMIT');
    expect((await admin!.query('select 1 from levav28_level_confirmations where user_id = $1', [me.userId])).rowCount).toBe(0);
  });

  it('leaves no user behind on a pooled connection', async () => {
    const people = await Promise.all([person(), person(), person()]);
    await Promise.all(people.map((p) => as(p).startReadyMade({ level: 'stores_manager' })));
    const seen = await Promise.all(Array.from({ length: 30 }, (_, i) => as(people[i % 3]!).current()));
    for (const [i, s] of seen.entries()) expect(s.week?.id).toBe(seen[i % 3]!.week?.id);
    expect(new Set(seen.map((s) => s.week?.id)).size).toBe(3);
    const { db } = await import('../../db/connection.js');
    const { sql } = await import('drizzle-orm');
    const rows = (await Promise.all(Array.from({ length: 10 }, () => db.execute(sql`select current_setting('app.user_id', true) as u`)))).flatMap((r) => (r as unknown as { rows: { u: string | null }[] }).rows);
    expect(rows.every((r) => !r.u)).toBe(true);
  });

  it('stops at the daily cap, and a failed call still counts', async () => {
    const me = await person();
    status = 500;
    expect(await code(as(me).setUp(intake))).toBe('LEVAV28_NOT_WRITTEN');
    await admin!.query(`insert into ai_usage (user_id, feature, outcome, model) select $1, 'levav28', 'started', 'kimi-k3' from generate_series(1, $2)`, [me.userId, LEVAV28_CALLS_PER_DAY - 1]);
    provider.mockClear();
    expect(await code(as(me).setUp(intake))).toBe('LEVAV28_LIMIT');
    expect(provider).not.toHaveBeenCalled();
  });

  it('needs a signed-in adult, consent, and no extra fields', async () => {
    expect(await code(as(null).current())).toBe('UNAUTHORIZED');
    const minor = await person(false);
    expect(await code(as(minor).setUp(intake))).toBe('AGE_CONFIRMATION_REQUIRED');
    expect(await code(as(minor).startReadyMade({ level: 'staff_accountant' }))).toBe('AGE_CONFIRMATION_REQUIRED');
    const me = await person();
    expect(await code(as(me).setUp({ ...intake, consent: false } as never))).not.toBeNull();
    expect(await code(as(me).setUp({ ...intake, userId: minor.userId } as never))).not.toBeNull();
    expect(provider).not.toHaveBeenCalled();
  });

  it('refuses changes and deletes, and a removed week takes its days and answers with it', async () => {
    const me = await person();
    const week = await as(me).startReadyMade({ level: 'staff_accountant' });
    const open = await as(me).openDay({ weekId: week.id });
    await as(me).answer({ weekId: week.id, day: 1, optionId: open.days[0]!.options[0]!.id });
    await expect(admin!.query(`update levav28_week_answers set outcome = 'sound' where user_id = $1`, [me.userId])).rejects.toThrow(/append-only/);
    await expect(app!.query('delete from levav28_weeks')).rejects.toThrow(/permission denied/);
    await admin!.query('delete from public.levav28_weeks where user_id = $1', [me.userId]);
    expect((await admin!.query('select 1 from levav28_week_answers where user_id = $1', [me.userId])).rowCount).toBe(0);
  });
});
