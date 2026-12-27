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

import { AI_PER_MINUTE, CLAUDE_USD_PER_DAY, pieceCeilingUsd } from '../lib/ai/guard.js';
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
const provider = vi.fn(async (url: string, init: { body: string }) => {
  const body = JSON.parse(init.body);
  const claude = url.includes('anthropic');
  const system = (claude ? body.system : body.messages[0].content) as string;
  const reply = system.startsWith('You set up') ? setting
    : system.startsWith('You check') ? { couldInjure: false, statesRule: false, mismatched: [], reason: '' } : dayReply;
  if (claude) return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 400 } }), { status });
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(reply) } }], usage: { prompt_tokens: 100, completion_tokens: 50 } }), { status });
});
const intake = { work: 'I sew school uniforms and dresses at home', goal: 'Run my own shop', seniority: 'doing', consent: true, terms: 3 } as const;
type Week = Awaited<ReturnType<ReturnType<typeof as>['openDay']>>;
/** Puts what the person has already done far enough back for a per-minute or 28-day limit not to apply. */
const age = async (who: Person, days = 0) => {
  await admin!.query(`set session_replication_role = replica; update ai_usage set created_at = created_at - interval '2 minutes' where user_id = '${who.userId}'; update levav28_week_days set created_at = created_at - interval '${days} days' where user_id = '${who.userId}'; set session_replication_role = default`);
};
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
    let week: Week = await as(me).setUp(intake);
    expect(week).toMatchObject({ source: 'generated', roleTitle: 'Tailor', days: [], finished: false, fallback: null });
    for (let day = 1; day <= 5; day += 1) {
      await age(me);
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
    expect(await code(as(me).setUp({ consent: true, terms: 3 }))).toBe('LEVAV28_WORK_REQUIRED');
    const { rows } = await admin!.query<{ id: string }>(
      `insert into talents (user_id, name, headline, bio, province, seniority, skills, expected_pay_min, phone) values ($1, 'Mutinta Zulu', 'Mutinta Zulu, accountant at Secret Employer, MZULU@SECRET.CO.ZM', 'Private story', 'Copperbelt', 'mid', $2, 7654, '+260977123456') returning id`,
      [me.userId, JSON.stringify(['Payroll'])]);
    await admin!.query(`insert into talent_experience (talent_id, title, organisation_name, start_year, is_current) values ($1, 'Accounts clerk, Secret Employer', 'Secret Employer Ltd', 2020, true)`, [rows[0]!.id]);
    const { profile } = await as(me).current();
    expect(profile).toEqual({ version: expect.any(String), headline: 'accountant, [email removed]', jobTitles: ['Accounts clerk'], skills: ['Payroll'], province: 'Copperbelt', seniority: 'doing' });
    // Only what the page showed may be sent.
    expect(await code(as(me).setUp({ consent: true, terms: 3 }))).toBe('LEVAV28_PROFILE_CHANGED');
    await admin!.query(`update talents set skills = '["Payroll","Added later"]' where user_id = $1`, [me.userId]);
    expect(await code(as(me).setUp({ profileVersion: profile!.version, consent: true, terms: 3 }))).toBe('LEVAV28_PROFILE_CHANGED');
    expect(provider).not.toHaveBeenCalled();
    const { version } = (await as(me).current()).profile!;
    expect(await as(me).setUp({ profileVersion: version, consent: true, terms: 3 })).toMatchObject({ source: 'generated', days: [] });
    const sent = provider.mock.calls[0]![1].body;
    expect(sent).toContain('Accounts clerk');
    expect(sent).not.toMatch(/Mutinta|Zulu|Secret Employer|Private story|7654|977123456|MZULU/);
  });

  it('draws different situations across weeks', async () => {
    const me = await person();
    for (let w = 0; w < 2; w += 1) {
      let week: Week = await as(me).setUp(intake);
      for (let day = 1; day <= 5; day += 1) {
        await age(me);
        week = await as(me).openDay({ weekId: week.id });
        week = await as(me).answer({ weekId: week.id, day, optionId: 'option_1' });
      }
      await age(me, 29);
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

  it('takes the person’s own name out of what they type', async () => {
    const me = await person();
    await admin!.query(`update public.users set name = 'Mwila Banda' where id = $1`, [me.userId]);
    await as(me).setUp({ ...intake, work: 'I am Mwila Banda and I sew uniforms', goal: 'Mwila Banda Tailoring, my own shop' });
    const sent = provider.mock.calls.map(([, init]) => init.body).join(' ');
    expect(sent).toContain('sew uniforms');
    expect(sent).not.toMatch(/Mwila|Banda/);
  });

  it('stores no copy of the typed text', async () => {
    const me = await person();
    await as(me).setUp({ ...intake, work: 'I repair purple umbrellas near the bus station' });
    const { rows } = await admin!.query('select setting::text s, consent_version from levav28_weeks where user_id = $1', [me.userId]);
    expect(rows[0].s).not.toContain('purple');
    expect(rows[0].consent_version).toBe('levav28.consent.v3');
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

  it('holds the limits when requests arrive together', async () => {
    const me = await person();
    const weeks = await Promise.all(Array.from({ length: WEEKS_PER_DAY }, () => as(me).setUp(intake)));
    // Five a minute are written; the rest get a ready-made week and never reach the provider.
    expect(provider).toHaveBeenCalledTimes(AI_PER_MINUTE);
    expect(weeks.filter((w) => w.fallback === 'limit')).toHaveLength(WEEKS_PER_DAY - AI_PER_MINUTE);
    provider.mockClear();
    expect(await code(as(me).setUp(intake))).toBe('LEVAV28_WEEK_LIMIT');
    expect(provider).not.toHaveBeenCalled();
    expect(await code(as(me).startReadyMade({ level: 'stores_manager' }))).toBe('LEVAV28_WEEK_LIMIT');
    expect((await admin!.query('select 1 from levav28_level_confirmations where user_id = $1', [me.userId])).rowCount).toBe(0);
  });

  it('starts one personal week in 28 days, even when several were set up first', async () => {
    const me = await person();
    const [a, b] = [await as(me).setUp(intake), await as(me).setUp(intake)];
    expect((await as(me).current()).nextPersonalWeek).toBeNull();
    const opened = await Promise.all([as(me).openDay({ weekId: a.id }), as(me).openDay({ weekId: b.id })]);
    expect(opened.map((w) => w.days[0]!.standIn).sort()).toEqual([false, true]);
    expect((await as(me).current()).nextPersonalWeek!.getTime()).toBeGreaterThan(Date.now() + 27 * 864e5);
    provider.mockClear();
    expect(await as(me).setUp(intake)).toMatchObject({ source: 'scripted', fallback: 'week', roleTitle: 'Team member' });
    expect(provider).not.toHaveBeenCalled();
    // Whichever week was set aside stays ready-made to its end, whatever day it reaches.
    let late: Week = opened.find((w) => w.days[0]!.standIn)!;
    for (let day = 1; day <= 4; day += 1) {
      await age(me);
      late = await as(me).answer({ weekId: late.id, day, optionId: 'option_1' });
      late = await as(me).openDay({ weekId: late.id });
    }
    expect(late.days.every((d) => d.standIn)).toBe(true);
    expect(provider).not.toHaveBeenCalled();
    // The week that did begin can be finished.
    let mine: Week = opened.find((w) => !w.days[0]!.standIn)!;
    mine = await as(me).answer({ weekId: mine.id, day: 1, optionId: 'option_1' });
    expect((await as(me).openDay({ weekId: mine.id })).days[1]!.standIn).toBe(false);
    await age(me, 29);
    expect((await as(me).setUp(intake)).fallback).toBeNull();
  });

  it('does not count a week the AI could not write', async () => {
    const me = await person();
    let week: Week = await as(me).setUp(intake);
    status = 500;
    week = await as(me).openDay({ weekId: week.id });
    expect(week.days[0]!.standIn).toBe(true);
    status = 200;
    expect((await as(me).current()).nextPersonalWeek).toBeNull();
    expect((await as(me).setUp(intake)).fallback).toBeNull();
  });

  it('keeps the week going with ready-made days when the provider fails or a limit is reached', async () => {
    const me = await person();
    let week: Week = await as(me).setUp(intake);
    week = await as(me).openDay({ weekId: week.id });
    week = await as(me).answer({ weekId: week.id, day: 1, optionId: 'option_1' });
    status = 500;
    week = await as(me).openDay({ weekId: week.id });
    expect(week.days.map((d) => d.standIn)).toEqual([false, true]);
    expect(week.days[0]!.answer).not.toBeNull();
    expect(week.people.map((p) => p.name)).toContain(week.days[1]!.from.name);
    expect(JSON.stringify(week)).not.toMatch(/outcome|kpi|unsound|dimension/);
    week = await as(me).answer({ weekId: week.id, day: 2, optionId: 'option_1' });
    status = 200;
    await age(me);
    await admin!.query(`insert into ai_usage (user_id, feature, outcome, model, created_at) select $1, 'levav28', 'started', 'kimi-k3', now() - interval '1 hour' from generate_series(1, $2)`, [me.userId, LEVAV28_CALLS_PER_DAY - 3]);
    provider.mockClear();
    week = await as(me).openDay({ weekId: week.id });
    expect(week.days[2]!.standIn).toBe(true);
    expect(provider).not.toHaveBeenCalled();
    for (let day = 3; day <= 5; day += 1) {
      week = await as(me).answer({ weekId: week.id, day, optionId: 'option_1' });
      week = await as(me).openDay({ weekId: week.id });
    }
    expect(week.finished).toBe(true);
    expect(new Set(week.days.map((d) => d.stimulus)).size).toBe(5);
  });

  it('gives a ready-made week close to the work when one cannot be written', async () => {
    status = 500;
    for (const [work, seniority, roleTitle] of [['Accountant', 'doing', 'Staff accountant'], ['I run the main stores', 'heading', 'Stores manager'], ['Primary school teacher', 'doing', 'Team member'], ['Cashier in a clothing store', 'doing', 'Team member'], ['Storekeeper', 'starting', 'New team member'], ['Account manager in sales', 'doing', 'Team member'], ['Nurse in charge', 'supervising', 'Supervisor']] as const) {
      const me = await person();
      const week = await as(me).setUp({ ...intake, work, seniority });
      expect(week).toMatchObject({ source: 'scripted', roleTitle, fallback: 'failed' });
      expect((await as(me).openDay({ weekId: week.id })).days[0]!.options).toHaveLength(3);
      // Levav chose this week, so it is not recorded as a level the person confirmed.
      expect((await admin!.query('select 1 from levav28_level_confirmations where user_id = $1', [me.userId])).rowCount).toBe(0);
    }
  });

  describe('with Claude switched on', () => {
    const clearClaude = async () => { await admin!.query(`set session_replication_role = replica; delete from ai_usage where model like 'claude-%'; set session_replication_role = default`); };
    beforeEach(async () => {
      vi.stubEnv('LEVAV28_AI_PROVIDER', 'anthropic');
      vi.stubEnv('ANTHROPIC_API_KEY', 'test-claude');
      vi.stubEnv('ANTHROPIC_BASE_URL', '');
      await clearClaude();
    });
    // The budget is shared by everyone, so nothing may be left behind for other tests.
    afterEach(() => clearClaude());

    it('writes with Haiku, records the agreement to Claude, and logs user, model, tokens and cost', async () => {
      const me = await person();
      const lines = vi.spyOn(console, 'log').mockImplementation(() => {});
      // A page left open from before this wording is refused, not assumed to have agreed.
      expect(await code(as(me).setUp({ work: intake.work, seniority: 'doing', consent: true } as never))).not.toBeNull();
      expect(provider).not.toHaveBeenCalled();
      const week = await as(me).setUp(intake);
      expect(week.fallback).toBeNull();
      expect(provider.mock.calls[0]![0]).toBe('https://api.anthropic.com/v1/messages');
      expect(JSON.parse(provider.mock.calls[0]![1].body)).toMatchObject({ model: 'claude-haiku-5-5', max_tokens: 1500 });
      const { rows } = await admin!.query(`select u.outcome, u.model, u.prompt_tokens, u.completion_tokens, u.cost_micro_usd, w.consent_version from ai_usage u join levav28_weeks w on w.user_id = u.user_id where u.user_id = $1 and u.outcome = 'ok'`, [me.userId]);
      expect(rows).toEqual([{ outcome: 'ok', model: 'claude-haiku-5-5', prompt_tokens: 1000, completion_tokens: 400, cost_micro_usd: 300, consent_version: 'levav28.consent.v3' }]);
      const logged = lines.mock.calls.map(([line]) => JSON.parse(line as string)).filter((line) => line.msg === 'ai.call');
      expect(logged).toEqual([expect.objectContaining({ userId: me.userId, feature: 'levav28', model: 'claude-haiku-5-5', promptTokens: 1000, completionTokens: 400, costUsd: 0.0003 })]);
      lines.mockRestore();
    });

    it('keeps a week agreed for Kimi by name with Kimi', async () => {
      const me = await person();
      vi.stubEnv('LEVAV28_AI_PROVIDER', 'kimi');
      const week = await as(me).setUp(intake);
      await admin!.query(`set session_replication_role = replica; update levav28_weeks set consent_version = 'levav28.consent.v2' where user_id = '${me.userId}'; set session_replication_role = default`);
      vi.stubEnv('LEVAV28_AI_PROVIDER', 'anthropic');
      provider.mockClear();
      expect((await as(me).openDay({ weekId: week.id })).days[0]!.standIn).toBe(false);
      expect(provider.mock.calls.some(([url]) => url.includes('anthropic'))).toBe(false);
    });

    it('never commits more than the day’s budget, across everyone and all at once', async () => {
      const spent = CLAUDE_USD_PER_DAY - 3.5 * pieceCeilingUsd('claude-haiku-5-5');
      const other = await person();
      await admin!.query(`insert into ai_usage (user_id, feature, outcome, model, cost_micro_usd) values ($1, 'cover_letter', 'started', 'claude-haiku-5-5', 0), ($1, 'cover_letter', 'ok', 'claude-haiku-5-5', $2)`, [other.userId, Math.round(spent * 1e6)]);
      let release = () => {};
      const gate = new Promise<void>((resolve) => { release = resolve; });
      const silent = async () => { await gate; throw new TypeError('network'); };
      provider.mockImplementationOnce(silent).mockImplementationOnce(silent).mockImplementationOnce(silent);
      const people = await Promise.all(Array.from({ length: 8 }, () => person()));
      const running = Promise.all(people.map((p) => as(p).setUp(intake)));
      await vi.waitFor(async () => expect((await admin!.query(`select 1 from levav28_weeks where user_id = any($1)`, [people.map((p) => p.userId)])).rowCount).toBe(5));
      release();
      const weeks = await running;
      expect(provider).toHaveBeenCalledTimes(3);
      expect(weeks.map((w) => w.fallback).sort()).toEqual(['failed', 'failed', 'failed', 'limit', 'limit', 'limit', 'limit', 'limit']);
      // A request that never answered is counted as if it had been billed in full.
      const { rows } = await admin!.query(`select min(cost_micro_usd)::int c from ai_usage where outcome = 'provider_error' and user_id = any($1)`, [people.map((p) => p.userId)]);
      expect(rows[0].c).toBeGreaterThan(1000);
      // A result carries its reservation's time, so the two can never fall on different days.
      const { rows: dated } = await admin!.query(`select user_id, count(*)::int total, count(distinct date_trunc('milliseconds', created_at))::int times from ai_usage where user_id = any($1) and model like 'claude-%' group by 1`, [people.map((p) => p.userId)]);
      expect(dated.map((row) => [row.total, row.times])).toEqual([[2, 1], [2, 1], [2, 1]]);
      // An error reply costs nothing, so the room it was given comes back.
      await clearClaude();
      const ceiling = pieceCeilingUsd('claude-haiku-5-5');
      await admin!.query(`insert into ai_usage (user_id, feature, outcome, model, cost_micro_usd) values ($1, 'cover_letter', 'started', 'claude-haiku-5-5', 0), ($1, 'cover_letter', 'ok', 'claude-haiku-5-5', $2)`, [other.userId, Math.round((CLAUDE_USD_PER_DAY - 1.5 * ceiling) * 1e6)]);
      status = 500;
      expect((await as(await person()).setUp(intake)).fallback).toBe('failed');
      expect((await as(await person()).setUp(intake)).fallback).toBe('failed');
      status = 200;
      // Kimi is not held back by Claude's budget.
      vi.stubEnv('LEVAV28_AI_PROVIDER', '');
      expect((await as(await person()).setUp(intake)).fallback).toBeNull();
    });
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
    expect((await as(me).setUp(intake)).fallback).toBe('failed');
    status = 200;
    await admin!.query(`insert into ai_usage (user_id, feature, outcome, model, created_at) select $1, 'levav28', 'started', 'kimi-k3', now() - interval '1 hour' from generate_series(1, $2)`, [me.userId, LEVAV28_CALLS_PER_DAY - 1]);
    provider.mockClear();
    expect((await as(me).setUp(intake)).fallback).toBe('limit');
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
