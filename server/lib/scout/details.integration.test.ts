/** PDR-0065 against a migrated Postgres as `levav_app`: which jobs are written out, once each, and what is kept. */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});
import { AiProviderError } from '../ai/kimi.js';
import { detailsLeft, fillDetails, type Reader } from './details.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
const drive = 'https://drive.google.com/file/d/1f0w-JbgTSPsj1PnUR/view';
const text = 'Site clerk wanted at a building site in Kitwe. '.repeat(6);
const answer = { found: true, overview: 'The clerk keeps the records of a building site in Kitwe and works with the foreman every day.', duties: ['Record deliveries', 'Keep the attendance register', 'File site reports'], requirements: ['A certificate in stores or records', 'Good handwriting'], offered: [], howToApply: ['Send a CV by email'] };
const usage = { promptTokens: 10, completionTokens: 10 };

describe.runIf(enabled)('full job details (database)', () => {
  let poster = ''; let calls = 0;
  const read: Reader = async (url) => ({ text, links: new Set([drive]), url });
  const ask = (async () => { calls += 1; return { data: { ...answer }, usage }; }) as never;
  const add = async (over: Record<string, unknown> = {}) => {
    const row = { source: 'curated', title: 'Site clerk', description: 'Short summary.', requirements: '- See the document', status: 'open', closes: null, ...over };
    const { rows } = await admin!.query<{ id: string }>(`insert into jobs (source, posted_by_user_id, employer_name, title, description, requirements, category, employment_type, work_mode, seniority, apply_method, apply_url, source_name, source_url, status, closes_at, expires_at, published_at)
      values ('curated', $1, 'Kitwe Builders', $2, $3, $4, 'other', 'full_time', 'on_site', 'mid', 'external_url', 'https://x.example/a', 'Board', $5, $6::job_status, $7::timestamptz, now() + interval '9 days', now()) returning id`, [poster, row.title, row.description, row.requirements, `https://board.example/${crypto.randomUUID()}`, row.status, row.closes]);
    return rows[0]!.id;
  };
  const job = async (id: string) => (await admin!.query(`select * from jobs where id = $1`, [id])).rows[0];
  beforeEach(async () => {
    vi.stubEnv('KIMI_API_KEY', 'test'); vi.stubGlobal('fetch', async () => { throw new Error('no network in tests'); }); calls = 0;
    poster ||= (await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [`details-${tag}@example.com`])).rows[0]!.id;
    // Other files leave open jobs behind; they are not part of these tests.
    await admin!.query(`update jobs set details_read_at = now() where details_read_at is null`);
  });
  afterAll(async () => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); await admin?.query(`update jobs set status = 'closed' where posted_by_user_id = $1`, [poster]); await admin?.end(); });

  it('writes out each open job once, keeps the old words, and leaves closed ones alone', async () => {
    const ids = [await add(), await add(), await add()];
    const shut = await add({ status: 'closed' }); const lapsed = await add({ closes: '2026-01-01' });
    expect(await detailsLeft()).toMatchObject({ left: 3, ready: 3, working: false });
    const both = await Promise.all([fillDetails({ actor: null, budgetMs: 200_000, read, ask }), fillDetails({ actor: null, budgetMs: 200_000, read, ask })]);
    expect(both[0].filled + both[1].filled).toBe(3); expect(calls).toBe(3);
    for (const id of ids) {
      const row = await job(id);
      expect(row.description).toContain('What you will do:\n- Record deliveries'); expect(row.requirements).toContain('- Good handwriting'); expect(row.details_url).toBe(drive);
      const { rows } = await admin!.query(`select actor_user_id, detail from job_audit_log where entity_id = $1 and action = 'job.auto_details'`, [id]);
      expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ actor_user_id: null, detail: { before: { description: 'Short summary.' } } });
    }
    for (const id of [shut, lapsed]) expect((await job(id)).description).toBe('Short summary.');
    expect(await detailsLeft()).toMatchObject({ left: 0 });
  });
  it('never leaves a job with less, but still links the document', async () => {
    const long = 'A careful description that an admin wrote. '.repeat(30); const id = await add({ description: long });
    expect(await fillDetails({ actor: null, budgetMs: 200_000, read, ask })).toMatchObject({ filled: 0, kept: 1 });
    expect(await job(id)).toMatchObject({ description: long, details_url: drive });
  });
  it('tries a failing advert three times, waiting in between, then stops', async () => {
    const id = await add(); const down = (async () => { calls += 1; throw new AiProviderError('down'); }) as never;
    for (let i = 0; i < 5; i += 1) {
      await fillDetails({ actor: null, budgetMs: 200_000, read, ask: down });
      await fillDetails({ actor: null, budgetMs: 200_000, read, ask: down });
      await admin!.query(`update jobs set details_attempted_at = now() - interval '11 minutes' where id = $1`, [id]);
    }
    expect(calls).toBe(3); expect((await job(id)).description).toBe('Short summary.'); expect(await detailsLeft()).toMatchObject({ left: 0 });
  });
  it('starts nothing it could not finish in time', async () => {
    await add(); expect(await fillDetails({ actor: null, budgetMs: 60_000, read, ask })).toMatchObject({ filled: 0 }); expect(calls).toBe(0);
  });
});
