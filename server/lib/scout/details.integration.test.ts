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
import { detailsLeft, fillDetails, retryFailed, type Reader } from './details.js';

import { jobsRouter } from '../../routes/jobs.js';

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
    const row = { source: 'curated', title: 'Site clerk', description: 'Short summary.', requirements: '- See the document', scouted: true, status: 'open', closes: null, ...over };
    const { rows } = await admin!.query<{ id: string }>(`insert into jobs (source, posted_by_user_id, employer_name, title, description, requirements, category, employment_type, work_mode, seniority, apply_method, apply_url, source_name, source_url, status, closes_at, expires_at, published_at)
      values ('curated', $1, 'Kitwe Builders', $2, $3, $4, 'other', 'full_time', 'on_site', 'mid', 'external_url', 'https://x.example/a', 'Board', $5, $6::job_status, $7::timestamptz, now() + interval '9 days', now()) returning id`, [poster, row.title, row.description, row.requirements, `https://board.example/${crypto.randomUUID()}`, row.status, row.closes]);
    if (row.scouted) await admin!.query(`insert into job_drafts (source_name, advert_url, advert_title, status, drafts) select 'Board', source_url, title, 'published', $2::jsonb from jobs where id = $1`, [rows[0]!.id, JSON.stringify([{ title: row.title, description: row.description, requirements: row.requirements }])]);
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
    expect(await detailsLeft(poster)).toMatchObject({ left: 3, ready: 3, working: false });
    const both = await Promise.all([fillDetails({ actor: null, budgetMs: 200_000, read, ask }), fillDetails({ actor: null, budgetMs: 200_000, read, ask })]);
    expect(both[0].filled + both[1].filled).toBe(3); expect(calls).toBe(3);
    for (const id of ids) {
      const row = await job(id);
      expect(row.description).toContain('What you will do:\n- Record deliveries'); expect(row.requirements).toContain('- Good handwriting'); expect(row.details_url).toBe(drive);
      // The document could not be read here, so members do not see it until an admin has checked it.
      expect(row.details_url_shown).toBe(false);
      const { rows } = await admin!.query(`select actor_user_id, detail from job_audit_log where entity_id = $1 and action = 'job.auto_details'`, [id]);
      expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ actor_user_id: null, detail: { before: { description: 'Short summary.' } } });
    }
    for (const id of [shut, lapsed]) expect((await job(id)).description).toBe('Short summary.');
    expect(await detailsLeft(poster)).toMatchObject({ left: 0 });
  });
  it('holds a job for an admin when the whole advert chooses people by who they are, and keeps the answer (PDR-0074)', async () => {
    const summary = await add();
    const clean = (async () => ({ data: { ...answer }, usage })) as never;
    const picky = (async () => ({ data: { ...answer, requirements: ['Must be male', 'Good handwriting'] }, usage })) as never;
    await fillDetails({ actor: null, budgetMs: 200_000, read, ask: picky });
    expect(await job(summary)).toMatchObject({ status: 'pending_review', review_note: 'HELD_OPEN_TO_ALL: Must be male', description: 'Short summary.' });
    // The advert's own words count even when the summary left them out.
    const page = await add(); const pageRead: Reader = async (url) => ({ text: `${text}\nMust be female aged 20 to 35.`, links: new Set([drive]), url });
    await fillDetails({ actor: null, budgetMs: 200_000, read: pageRead, ask: clean });
    const held = await job(page); expect(held).toMatchObject({ status: 'pending_review', review_note: 'HELD_OPEN_TO_ALL: Must be female aged 20 to 35' });
    expect((await admin!.query(`select detail from job_audit_log where entity_id = $1 and action = 'job.auto_details'`, [page])).rows).toEqual([{ detail: { heldFor: 'Must be female aged 20 to 35' } }]);
    const caller = jobsRouter.createCaller({ user: { userId: poster, email: 'a@example.com', accessLevel: 'admin' } } as never);
    expect((await caller.adminQueue()).pendingJobs.find((one) => one.id === page)?.doubt).toBe('Must be female aged 20 to 35');
    await expect(caller.adminReviewJob({ id: page, decision: 'approve' })).rejects.toMatchObject({ message: 'JOB_SHUTS_PEOPLE_OUT: Must be female aged 20 to 35' });
    await caller.adminReviewJob({ id: page, decision: 'approve', openToAll: true });
    const back = await job(page); expect(back.status).toBe('open'); expect(back.review_note).toBeNull();
    expect([back.published_at, back.expires_at]).toEqual([held.published_at, held.expires_at]);
    await admin!.query(`update jobs set details_attempted_at = null, details_attempts = 0 where id = $1`, [page]);
    await fillDetails({ actor: null, budgetMs: 200_000, read: pageRead, ask: clean });
    const done = await job(page); expect(done.status).toBe('open'); expect(done.description).toContain('Record deliveries');
  });
  it('keeps a longer description while filling in thin requirements', async () => {
    const long = 'A careful description that an admin wrote. '.repeat(30); const id = await add({ description: long });
    expect(await fillDetails({ actor: null, budgetMs: 200_000, read, ask })).toMatchObject({ filled: 1 });
    expect(await job(id)).toMatchObject({ description: long, details_url: drive, requirements: '- A certificate in stores or records\n- Good handwriting' });
  });
  it('never trades requirements for a longer description', async () => {
    const four = '- Diploma\n- 3 years of experience\n- Driving licence\n- Own transport'; const id = await add({ requirements: four });
    expect(await fillDetails({ actor: null, budgetMs: 200_000, read, ask })).toMatchObject({ filled: 1 });
    expect((await job(id)).requirements).toBe(four); expect((await job(id)).description).toContain('Record deliveries');
  });
  it('leaves words a person wrote or edited', async () => {
    const id = await add({ scouted: false, description: 'Call at the gate on Mondays only.' });
    expect(await fillDetails({ actor: null, budgetMs: 200_000, read, ask })).toMatchObject({ filled: 0, kept: 1 });
    expect((await job(id)).description).toBe('Call at the gate on Mondays only.');
  });
  it('tries a failing advert three times, waiting in between, then stops', async () => {
    const id = await add(); const down = (async () => { calls += 1; throw new AiProviderError('down'); }) as never;
    for (let i = 0; i < 5; i += 1) {
      await fillDetails({ actor: null, budgetMs: 200_000, read, ask: down });
      await fillDetails({ actor: null, budgetMs: 200_000, read, ask: down });
      await admin!.query(`update jobs set details_attempted_at = now() - interval '11 minutes' where id = $1`, [id]);
    }
    expect(calls).toBe(3); expect((await job(id)).description).toBe('Short summary.'); expect(await detailsLeft(poster)).toMatchObject({ left: 0, failed: 1 });
    await retryFailed(); expect(await detailsLeft(poster)).toMatchObject({ left: 1, failed: 0 });
  });
  it('shows a linked document to members only after an admin says so', async () => {
    const id = await add(); await fillDetails({ actor: null, budgetMs: 200_000, read, ask });
    const as = (userId: string, accessLevel: string) => jobsRouter.createCaller({ user: { userId, email: 'x@example.com', accessLevel }, session: {} } as never);
    const member = (await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [`details-m-${tag}@example.com`])).rows[0]!.id;
    expect(await as(member, 'standard').getById({ id })).toMatchObject({ detailsUrl: null, detailsUrlShown: null });
    expect(await as(poster, 'admin').getById({ id })).toMatchObject({ detailsUrl: drive, detailsUrlShown: false });
    await expect(as(member, 'standard').adminShowDocument({ id, show: true })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(await as(poster, 'admin').adminShowDocument({ id, show: true })).toEqual({ jobs: 1 });
    expect(await as(member, 'standard').getById({ id })).toMatchObject({ detailsUrl: drive });
    expect((await jobsRouter.createCaller({ user: null, session: {} } as never).getById({ id })).detailsUrl).toBeNull();
  });
  it('starts nothing it could not finish in time', async () => {
    await add(); expect(await fillDetails({ actor: null, budgetMs: 60_000, read, ask })).toMatchObject({ filled: 0 }); expect(calls).toBe(0);
  });
});
