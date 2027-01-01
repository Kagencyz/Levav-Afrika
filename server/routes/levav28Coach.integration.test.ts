/** The Levav 28 coach (PDR-0069) against a fully migrated Postgres as `levav_app`, with a stand-in AI provider. */
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});

import { COACH_CALLS_PER_DAY, levav28Router } from './levav28.js';

type Person = { userId: string; email: string; accessLevel: 'standard' | 'admin' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;
const as = (who: Person | null) => levav28Router.createCaller({ user: who as Person, session: {} } as never);
const code = (run: Promise<unknown>) => run.then(() => null, (e: { message: string }) => e.message);

async function person(accessLevel: Person['accessLevel'] = 'standard', adult = true): Promise<Person> {
  const email = `${adult ? '' : 'unconfirmed-'}l28-coach-${randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>('insert into auth.users (email) values ($1) returning id', [email]);
  return { userId: rows[0]!.id, email, accessLevel };
}
/** A ready-made week with its first decision made: the coach works there too. */
async function decided(who: Person) {
  const week = await as(who).startReadyMade({ level: 'staff_accountant' });
  await as(who).openDay({ weekId: week.id });
  return as(who).answer({ weekId: week.id, day: 1, optionId: 'option_1' });
}

const replies = {
  1: { kind: 'question', reply: 'Saving time matters here, and you said so.', question: 'Who else needs to know before lunch?' },
  2: { kind: 'scene', says: 'I still need that number today, so what do I tell them?', question: 'What would you say back?' },
  3: { kind: 'close', strong: 'You named the person who was waiting.', sharpen: 'Give a time, so they can plan around it.', words: 'I will have the number for you by eleven.', next: 'Give one person a clear time this week.' },
};
let special: unknown = null;
let status = 200;
const provider = vi.fn(async (_url: string, init: { body: string }) => {
  const { system } = JSON.parse(init.body) as { system: string };
  const reply = special ?? (system.includes('"scene"') ? replies[2] : system.includes('"close"') ? replies[3] : replies[1]);
  return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 100 } }), { status });
});
const turnsOf = async (who: Person) => (await admin!.query('select step, said, reply from levav28_coach_turns where user_id = $1 order by step', [who.userId])).rows;

describe.runIf(enabled)('Levav 28 coach (database)', () => {
  const clear = () => admin!.query(`set session_replication_role = replica; delete from ai_usage where model like 'claude-%'; set session_replication_role = default`);
  beforeEach(async () => {
    special = null;
    status = 200;
    provider.mockClear();
    vi.stubGlobal('fetch', provider);
    vi.stubEnv('LEVAV28_COACH', 'on');
    vi.stubEnv('LEVAV28_AI_PROVIDER', 'anthropic');
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-claude');
    vi.stubEnv('ANTHROPIC_BASE_URL', '');
    await clear();
  });
  afterEach(async () => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); await clear(); });
  afterAll(async () => { await admin?.end(); await app?.end(); });

  it('talks a decision through to the end, keeps it, and changes nothing else', async () => {
    const me = await person();
    let week = await decided(me);
    const before = week.days[0]!.answer;
    expect(week.days[0]!.coach).toEqual({ turns: [], finished: false });
    expect((await as(me).current()).coach).toEqual({ available: true, agreed: false, earlierTalks: false });
    for (const step of [1, 2, 3] as const) {
      week = await as(me).coachSay({ weekId: week.id, day: 1, step, text: `My answer ${step}`, ...(step === 1 ? { terms: 1 as const } : {}) });
      expect(week.days[0]!.coach.turns[step - 1]).toEqual({ step, said: `My answer ${step}`, reply: replies[step] });
    }
    expect(week.days[0]!.coach.finished).toBe(true);
    expect(week.days[0]!.answer).toEqual(before);
    expect(JSON.stringify(week)).not.toMatch(/outcome|kpi|unsound|dimension/);
    expect(await as(me).current()).toMatchObject({ coach: { available: true, agreed: true }, week });
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 3, text: 'Once more' }))).toBe('LEVAV28_COACH_MOVED_ON');
    const { rows } = await admin!.query(`select (select count(*) from evidence_nodes where subject_user_id = $1)::int e, (select count(*) from domain_events where payload::text like '%' || $1 || '%' and event_type like 'levav28%')::int d, (select count(*) from ai_usage where user_id = $1 and feature = 'levav28_coach' and outcome = 'ok')::int u`, [me.userId]);
    expect(rows[0]).toEqual({ e: 0, d: 0, u: 3 });
    // The next day still opens: talking is optional and never in the way.
    expect((await as(me).openDay({ weekId: week.id })).days).toHaveLength(2);
  });

  it('asks for agreement first, and sends nothing without it', async () => {
    const me = await person();
    const week = await decided(me);
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster' }))).toBe('LEVAV28_COACH_CONSENT');
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 2 as never }))).not.toBeNull();
    expect(provider).not.toHaveBeenCalled();
  });

  it('opens only when its switch says so, for admins first', async () => {
    const [me, boss] = [await person(), await person('admin')];
    const [mine, theirs] = [await decided(me), await decided(boss)];
    const say = (who: Person, weekId: string) => code(as(who).coachSay({ weekId, day: 1, step: 1, text: 'Because it is faster', terms: 1 }));
    for (const off of ['', 'yes', 'admin']) {
      vi.stubEnv('LEVAV28_COACH', off);
      expect(await say(me, mine.id)).toBe('AI_UNAVAILABLE');
      expect((await as(me).current()).coach.available).toBe(false);
    }
    expect(provider).not.toHaveBeenCalled();
    expect(await say(boss, theirs.id)).toBeNull();
  });

  it('keeps nothing that was typed when it stops for care, and ends there', async () => {
    const me = await person();
    const week = await decided(me);
    special = { kind: 'care' };
    const after = await as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'purple private words', terms: 1 });
    expect(after.days[0]!.coach).toEqual({ turns: [{ step: 1, said: null, reply: { kind: 'care' } }], finished: true });
    expect(JSON.stringify(await turnsOf(me))).not.toContain('purple');
    special = null;
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 2, text: 'Carry on' }))).toBe('LEVAV28_COACH_MOVED_ON');
  });

  it('keeps nothing when the answer cannot be used or the provider fails, so it can be sent again', async () => {
    const me = await person();
    const week = await decided(me);
    const say = () => as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 });
    special = { kind: 'unrelated' };
    expect(await code(say())).toBe('LEVAV28_COACH_UNRELATED');
    special = { kind: 'question', reply: 'You scored 9 out of 10 for that.', question: 'Shall we go on?' };
    expect(await code(say())).toBe('LEVAV28_COACH_FAILED');
    special = null;
    status = 500;
    expect(await code(say())).toBe('LEVAV28_COACH_FAILED');
    expect(await turnsOf(me)).toEqual([]);
    status = 200;
    expect((await say()).days[0]!.coach.turns).toHaveLength(1);
  });

  it('sends no name or contact detail, and keeps no contact detail', async () => {
    const me = await person();
    await admin!.query(`update public.users set name = 'Mwila Banda' where id = $1`, [me.userId]);
    const week = await decided(me);
    await as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'I am Mwila Banda, call 0977123456, and it is faster', terms: 1 });
    await as(me).coachSay({ weekId: week.id, day: 1, step: 2, text: 'It is still faster' });
    const sent = provider.mock.calls.map(([, init]) => init.body).join(' ');
    expect(sent).toContain('it is faster');
    expect(sent).not.toMatch(/Mwila Banda|0977123456/);
    expect(JSON.stringify(await turnsOf(me))).not.toContain('0977123456');
  });

  it('keeps one person’s talk from another, in the route and in the database', async () => {
    const [me, other] = [await person(), await person()];
    const week = await decided(me);
    await as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 });
    expect(await code(as(other).coachSay({ weekId: week.id, day: 1, step: 2, text: 'Hello there', terms: 1 }))).toBe('LEVAV28_ANSWER_NOT_FOUND');
    expect(await code(as(null).coachSay({ weekId: week.id, day: 1, step: 2, text: 'Hello there', terms: 1 }))).not.toBeNull();
    expect((await app!.query('select 1 from levav28_coach_turns')).rowCount).toBe(0);
    await expect(app!.query(`insert into levav28_coach_turns (week_id, user_id, day, step, said, reply, model, prompt_version, consent_version) values ($1, $2, 1, 2, 'x', '{"kind":"question"}', 'm', 'p', 'c')`, [week.id, me.userId])).rejects.toThrow(/row-level security/);
    await expect(app!.query('update levav28_coach_turns set said = null')).rejects.toThrow(/permission denied/);
    await expect(app!.query('delete from levav28_coach_turns')).rejects.toThrow(/permission denied/);
  });

  it('speaks only about a decision that has been made, and only to adults', async () => {
    const me = await person();
    const week = await as(me).startReadyMade({ level: 'staff_accountant' });
    await as(me).openDay({ weekId: week.id });
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 }))).toBe('LEVAV28_ANSWER_NOT_FOUND');
    const young = await person('standard', false);
    expect(await code(as(young).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 }))).toBe('AGE_CONFIRMATION_REQUIRED');
    expect(provider).not.toHaveBeenCalled();
  });

  it('keeps one reply when the same answer arrives twice', async () => {
    const me = await person();
    const week = await decided(me);
    await Promise.all([1, 2].map(() => code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 }))));
    expect(await turnsOf(me)).toHaveLength(1);
  });

  it('writes one reply at a time, so a care reply can never lose to a copy of the same answer', async () => {
    const me = await person();
    const week = await decided(me);
    const say = () => code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 }));
    expect((await Promise.all([say(), say(), say()])).filter((result) => result === null)).toHaveLength(1);
    expect(provider).toHaveBeenCalledTimes(1);
  });

  it('keeps talks readable after a new week is set up, for their owner only', async () => {
    const [me, other] = [await person(), await person()];
    const week = await decided(me);
    await as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 });
    const next = await as(me).startReadyMade({ level: 'stores_manager' });
    expect((await as(me).current()).coach.earlierTalks).toBe(true);
    const talks = await as(me).earlierTalks({ exceptWeekId: next.id });
    expect(talks).toEqual([expect.objectContaining({ day: 1, chosen: week.days[0]!.options[0]!.text, turns: [{ step: 1, said: 'Because it is faster', reply: replies[1] }] })]);
    expect(JSON.stringify(talks)).not.toMatch(/outcome|kpi|unsound|dimension/);
    expect(await as(other).earlierTalks({ exceptWeekId: week.id })).toEqual([]);
  });

  it('refuses text it could not keep before paying for a reply', async () => {
    const me = await person();
    const week = await decided(me);
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'ab\u0000cd', terms: 1 }))).not.toBeNull();
    expect(provider).not.toHaveBeenCalled();
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'a@b.co '.repeat(113), terms: 1 }))).toBeNull();
  });

  it('has its own daily limit, which leaves the week alone', async () => {
    const me = await person();
    const week = await decided(me);
    await admin!.query(`insert into ai_usage (user_id, feature, outcome, model, created_at) select $1, 'levav28_coach', 'started', 'kimi-k3', now() - interval '1 hour' from generate_series(1, $2)`, [me.userId, COACH_CALLS_PER_DAY]);
    expect(await code(as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 }))).toBe('LEVAV28_COACH_LIMIT');
    expect(provider).not.toHaveBeenCalled();
    expect((await as(me).openDay({ weekId: week.id })).days).toHaveLength(2);
  });

  it('goes when the person’s weeks are removed', async () => {
    const me = await person();
    const week = await decided(me);
    await as(me).coachSay({ weekId: week.id, day: 1, step: 1, text: 'Because it is faster', terms: 1 });
    await admin!.query('delete from levav28_weeks where user_id = $1', [me.userId]);
    expect(await turnsOf(me)).toEqual([]);
  });
});
