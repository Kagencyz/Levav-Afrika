/** PDR-0053 against a real, fully migrated Postgres as `levav_app`. The AI provider is a stub. */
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
import { IMPROVES_PER_DAY, cvRouter } from './cv.js';
import { lettersRouter } from './letters.js';

type Who = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
const api = (who: Who | null) => cvRouter.createCaller({ user: who, session: {} });
async function member(key: string, bio: string | null = 'I keep stock.') {
  const email = `cv-${key.toLowerCase()}-${tag}@example.com`;
  const { rows } = await admin!.query(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ name: `${key} Banda` })]);
  const talent = await admin!.query(`insert into public.talents (user_id, name, phone, headline, bio, skills, vetting_status) values ($1, $2, '0977000222', 'Hard work pays', $3, '["Stock control"]', 'vetted') returning id`, [rows[0].id, `${key} Banda`, bio]);
  return { who: { userId: rows[0].id, email, accessLevel: 'standard' } as Who, talentId: talent.rows[0].id as string };
}
const job = async (talentId: string, description: string | null) => (await admin!.query(`insert into public.talent_experience (talent_id, title, organisation_name, start_year, is_current, description) values ($1, 'Stores Clerk', 'Kabwata Hardware', 2021, true, $2) returning id`, [talentId, description])).rows[0].id as string;
const reply = (content: unknown) => { const stub = vi.fn(async (_u: unknown, _i?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(content) } }], usage: { prompt_tokens: 10, completion_tokens: 10 } }))); vi.stubGlobal('fetch', stub); return stub; };

describe.runIf(enabled)('better CV wording', () => {
  let me: Awaited<ReturnType<typeof member>>; let other: Awaited<ReturnType<typeof member>>; let mine: string;
  const before = 'i count stock for Kunda Banda shop every week';
  beforeAll(async () => { me = await member('Kunda'); other = await member('Mutale', null); mine = await job(me.talentId, before); });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.KIMI_API_KEY; });
  afterAll(async () => { await admin?.end(); });

  it('suggests, saves nothing, and sends no private details', async () => {
    process.env.KIMI_API_KEY = 'test';
    const stub = reply({ concerns: [{ quote: 'Hard work pays', kind: 'vague', why: 'This is a slogan. It does not say what work you do.' }, { quote: 'Award-winning clerk', kind: 'unproven', why: 'Nothing shows this award.' }], headline: 'Stores clerk with stock control', summary: 'Led 40 people at SAP.', jobs: [{ job: 1, lines: ['Count stock for [NAME1] shop every week'] }], questions: ['What did the weekly counts change?'] });
    const found = await api(me.who).improve();
    expect(String(stub.mock.calls[0]![1]!.body)).not.toMatch(/Kunda|0977000222|@example/);
    expect(found).toEqual({ concerns: [{ kind: 'vague', quote: 'Hard work pays', why: 'This is a slogan. It does not say what work you do.' }], headline: { before: 'Hard work pays', after: 'Stores clerk with stock control' }, summary: null, jobs: [{ id: mine, title: 'Stores Clerk', organisation: 'Kabwata Hardware', before, after: 'Count stock for Kunda Banda shop every week' }], questions: ['What did the weekly counts change?'] });
    expect((await admin!.query('select headline from public.talents where id = $1', [me.talentId])).rows[0].headline).toBe('Hard work pays');
  });

  it('saves only what the owner accepts, and never over a newer edit', async () => {
    await expect(api(null).accept({ part: 'headline', before: 'Hard work pays', after: 'Stores clerk' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(api(other.who).accept({ part: 'job', id: mine, before, after: 'Taken over' })).rejects.toMatchObject({ message: 'CV_CHANGED' });
    await expect(api(me.who).accept({ part: 'job', id: mine, before: 'something older', after: 'New' })).rejects.toMatchObject({ message: 'CV_CHANGED' });
    for (const input of [{ part: 'headline', before: null, after: 'Stores\nclerk' }, { part: 'summary', before: null, after: 'a\u0000b' }, { part: 'job', id: mine, before, after: 'x'.repeat(2001) }] as const) await expect(api(me.who).accept(input)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await api(me.who).accept({ part: 'job', id: mine, before, after: 'Count stock every week' });
    await api(me.who).accept({ part: 'headline', before: 'Hard work pays', after: 'Stores clerk' });
    await api(me.who).accept({ part: 'summary', before: 'I keep stock.', after: 'Keeps stock.' });
    const { rows } = await admin!.query('select t.headline, t.bio, t.vetting_status, t.name, e.description from public.talents t join public.talent_experience e on e.talent_id = t.id where t.id = $1', [me.talentId]);
    expect(rows[0]).toEqual({ headline: 'Stores clerk', bio: 'Keeps stock.', vetting_status: 'vetted', name: 'Kunda Banda', description: 'Count stock every week' });
  });

  it('needs something to work with, an adult, and stays inside the daily limit', async () => {
    process.env.KIMI_API_KEY = 'test'; const stub = reply({});
    await expect(api(other.who).improve()).rejects.toMatchObject({ message: 'CV_TOO_THIN' });
    await admin!.query('delete from public.age_confirmations where user_id = $1', [me.who.userId]);
    await expect(api(me.who).improve()).rejects.toMatchObject({ message: 'AGE_CONFIRMATION_REQUIRED' });
    await expect(api(me.who).accept({ part: 'headline', before: 'Stores clerk', after: 'Clerk' })).rejects.toMatchObject({ message: 'AGE_CONFIRMATION_REQUIRED' });
    await admin!.query('insert into public.age_confirmations (user_id) values ($1)', [me.who.userId]);
    await admin!.query(`insert into public.ai_usage (user_id, feature, outcome, model, created_at) select $1, 'cv_improve', 'started', 'x', now() - interval '2 hours' from generate_series(1, $2)`, [me.who.userId, IMPROVES_PER_DAY]);
    await expect(api(me.who).improve()).rejects.toMatchObject({ message: 'CV_LIMIT' });
    expect(stub).not.toHaveBeenCalled();
    delete process.env.KIMI_API_KEY;
    await expect(api(me.who).improve()).rejects.toMatchObject({ message: 'AI_UNAVAILABLE' });
  });

  it('polishes a letter for a job the member typed in', async () => {
    process.env.KIMI_API_KEY = 'test';
    const letter = 'Mutale Banda\n0977000222\n\nDear Zambeef hiring team,\n\nMy skills include stock control, and I am ready to start at once.\n\nYours faithfully,\nMutale Banda';
    const stub = reply({ letter: letter.replaceAll('Mutale Banda', '[NAME2]').replace('0977000222', '[CONTACT1]') });
    const letters = lettersRouter.createCaller({ user: other.who, session: {} });
    expect((await letters.polish({ typed: { role: 'Stores Clerk', employer: 'Zambeef' }, letter })).letter).toBe(letter);
    expect(String(stub.mock.calls[0]![1]!.body)).toContain('Employer: Zambeef');
    await expect(letters.polish({ typed: { role: 'x\ny', employer: 'Zambeef' }, letter } as never)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('checks a letter beside the CV, quotes the member and sends no private details', async () => {
    process.env.KIMI_API_KEY = 'test';
    const letter = 'Kunda Banda\n0977000222\n\nDear Zambeef hiring team,\n\nI am a certified accountant and I count stock every week for a shop.\n\nYours faithfully,\nKunda Banda';
    const stub = reply({ concerns: [{ quote: 'certified accountant', kind: 'unproven', why: 'Your CV shows no accounting study or licence.' }, { quote: 'chief accountant', kind: 'conflict', why: 'Not in the letter at all.' }], questions: ['Which accounts have you kept?'] });
    const letters = lettersRouter.createCaller({ user: me.who, session: {} });
    const input = { typed: { role: 'Accountant Kunda Banda', employer: 'Zambeef' }, letter };
    expect(await letters.check(input)).toEqual({ concerns: [{ kind: 'unproven', quote: 'certified accountant', why: 'Your CV shows no accounting study or licence.' }], questions: ['Which accounts have you kept?'] });
    const sent = String(stub.mock.calls[0]![1]!.body);
    expect(sent).toContain('Kabwata Hardware');
    expect(sent).not.toMatch(/Kunda|0977000222|@example/);
    await expect(lettersRouter.createCaller({ user: null, session: {} }).check(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    delete process.env.KIMI_API_KEY;
    await expect(letters.check(input)).rejects.toMatchObject({ message: 'AI_UNAVAILABLE' });
  });
});
