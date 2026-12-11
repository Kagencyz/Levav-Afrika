/**
 * PDR-0026 CV reader against a real, fully migrated Postgres as levav_app.
 * The AI call is replaced with a fake; what is tested here is Levav's side:
 * availability, the daily limit, usage logging and that nothing is saved.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const appUrl = process.env.JOBS_IT_DATABASE_URL;
const adminUrl = process.env.JOBS_IT_ADMIN_URL;
const enabled = Boolean(appUrl && adminUrl);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

const sentToAi: string[] = [];
vi.mock('../lib/ai/kimi.js', async (original) => {
  const real = await original<typeof import('../lib/ai/kimi.js')>();
  return {
    ...real,
    aiConfig: () => ({ enabled: process.env.FAKE_AI_OFF !== '1', apiKey: 'k', baseUrl: 'https://x.test/v1', model: 'kimi-k2.6' }),
    chatJson: vi.fn(async (_schema: unknown, messages: { content: string }[]) => {
      sentToAi.push(messages.map((m) => m.content).join('\n'));
      if (process.env.FAKE_AI_FAIL === '1') throw new real.AiInvalidOutputError('bad');
      return {
        data: {
          headline: 'Electrician, industrial wiring', summary: null, skills: ['PLC troubleshooting'], province: 'North-Western',
          town: 'Solwezi', seniority: 'mid', languages: ['English'],
          experience: [{ title: 'Electrical Technician', organisation: 'Kansanshi Mining PLC', startYear: 2019, endYear: null, isCurrent: true, description: null }],
          education: [],
        },
        usage: { promptTokens: 2000, completionTokens: 500 },
      };
    }),
  };
});

import { cvImportRouter, CV_IMPORTS_PER_DAY } from './cvImport.js';

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;
const pdf = readFileSync(resolve(__dirname, '../lib/cvImport/__fixtures__/cv.pdf')).toString('base64');

describe.runIf(enabled)('cvImport against Postgres as levav_app', () => {
  let person: { userId: string; email: string; accessLevel: 'standard' };
  const as = () => cvImportRouter.createCaller({ user: person, session: {} });

  beforeAll(async () => {
    const email = `cv-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const { rows } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ name: 'Test cv' })]);
    person = { userId: rows[0]!.id, email, accessLevel: 'standard' };
  });
  afterAll(async () => { await admin?.end(); });

  it('refuses signed-out callers', async () => {
    await expect(cvImportRouter.createCaller({ user: null, session: {} }).status()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('returns a draft, sends no contact details, logs usage and saves nothing to the profile', async () => {
    const draft = await as().read({ mimeType: 'application/pdf', base64: pdf });
    expect(draft).toMatchObject({ headline: 'Electrician, industrial wiring', province: 'North-Western', seniority: 'mid' });
    expect(sentToAi.at(-1)).not.toMatch(/977|mwila@example\.com/);
    const { rows: usage } = await admin!.query(
      `select outcome, prompt_tokens, completion_tokens, cost_micro_usd from ai_usage where user_id = $1 order by created_at, outcome`, [person.userId]);
    expect(usage).toEqual([
      { outcome: 'started', prompt_tokens: 0, completion_tokens: 0, cost_micro_usd: 0 },
      { outcome: 'ok', prompt_tokens: 2000, completion_tokens: 500, cost_micro_usd: 3900 },
    ]);
    const { rows: talents } = await admin!.query(`select 1 from talents where user_id = $1`, [person.userId]);
    expect(talents).toHaveLength(0);
    expect(await as().status()).toMatchObject({ available: true, remainingToday: CV_IMPORTS_PER_DAY - 1 });
  });

  it('counts failed reads too, and stops at the daily limit', async () => {
    process.env.FAKE_AI_FAIL = '1';
    await expect(as().read({ mimeType: 'application/pdf', base64: pdf })).rejects.toMatchObject({ message: 'CV_READ_FAILED' });
    delete process.env.FAKE_AI_FAIL;
    for (let i = 0; i < CV_IMPORTS_PER_DAY - 2; i += 1) await as().read({ mimeType: 'application/pdf', base64: pdf });
    await expect(as().read({ mimeType: 'application/pdf', base64: pdf })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'CV_IMPORT_LIMIT' });
  });

  it('holds the daily limit when requests arrive in parallel', async () => {
    const email = `race-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const { rows } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
    const racer = { userId: rows[0]!.id, email, accessLevel: 'standard' as const };
    const caller = cvImportRouter.createCaller({ user: racer, session: {} });
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () => caller.read({ mimeType: 'application/pdf', base64: pdf })),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(CV_IMPORTS_PER_DAY);
    const { rows: started } = await admin!.query(`select count(*)::int as n from ai_usage where user_id = $1 and outcome = 'started'`, [racer.userId]);
    expect(started[0].n).toBe(CV_IMPORTS_PER_DAY);
  });

  it('counts a rejected file against the limit', async () => {
    const email = `bad-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const { rows } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
    const caller = cvImportRouter.createCaller({ user: { userId: rows[0]!.id, email, accessLevel: 'standard' }, session: {} });
    await expect(caller.read({ mimeType: 'application/pdf', base64: Buffer.from('not a pdf at all, just text').toString('base64') }))
      .rejects.toMatchObject({ message: 'CV_WRONG_TYPE' });
    expect(await caller.status()).toMatchObject({ remainingToday: CV_IMPORTS_PER_DAY - 1 });
  });

  it('gives anon and authenticated no access to the usage log', async () => {
    const { rows } = await admin!.query(
      `select grantee, privilege_type from information_schema.role_table_grants where table_name = 'ai_usage' and grantee in ('anon','authenticated','PUBLIC')`);
    expect(rows).toEqual([]);
  });

  it('cannot change or remove usage rows as levav_app', async () => {
    const appPool = new Pool({ connectionString: appUrl });
    try {
      await expect(appPool.query(`update ai_usage set prompt_tokens = 0`)).rejects.toThrow(/permission denied/);
      await expect(appPool.query(`delete from ai_usage`)).rejects.toThrow(/permission denied/);
    } finally {
      await appPool.end();
    }
  });

  it('reports unavailable when AI is not configured', async () => {
    process.env.FAKE_AI_OFF = '1';
    try {
      expect(await as().status()).toMatchObject({ available: false, remainingToday: 0 });
      await expect(as().read({ mimeType: 'application/pdf', base64: pdf })).rejects.toMatchObject({ message: 'AI_UNAVAILABLE' });
    } finally {
      delete process.env.FAKE_AI_OFF;
    }
  });
});
