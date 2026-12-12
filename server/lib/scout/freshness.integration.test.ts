/**
 * PDR-0029 listing freshness against a real, fully migrated Postgres as levav_app.
 * Advert pages are served by a fake fetcher; what is tested is which listings
 * close, which stay open, the two-strike rule for missing pages, the audit
 * trail, and that employer listings and unreachable sites are left alone.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { FetchRefusedError, type fetchPage } from './fetchPage.js';
import { AUTO_CLOSED, checkAdvert, checkListings } from './freshness.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const html = (body: string) => ({ url: 'https://x.zm/', kind: 'html' as const, body: Buffer.from(`<html><body>${body}</body></html>`) });

/** Pages by URL suffix. */
const pages: Record<string, () => ReturnType<typeof fetchPage>> = {
  open: async () => html('<h1>Accountant</h1><p>Apply by 20 December.</p>'),
  closedText: async () => html('<div class="banner">This job has expired.</div><h1>Accountant</h1>'),
  closedLow: async () => html(`<h1>Accountant</h1><p>${'Duties. '.repeat(600)}</p><footer>Related: this job has expired</footer>`),
  gone: async () => { throw new FetchRefusedError('http_error', 'gone', 404); },
  timeout: async () => { throw new FetchRefusedError('timeout', 'slow'); },
  serverError: async () => { throw new FetchRefusedError('http_error', 'oops', 503); },
};
const fakeFetch = (async (url: string) => {
  const key = url.split('/').pop()!;
  const page = pages[key];
  if (!page) throw new Error(`no fake page for ${url}`);
  return page();
}) as typeof fetchPage;

describe('checkAdvert', () => {
  it('reads what the page says about itself', async () => {
    expect(await checkAdvert('https://x.zm/open', fakeFetch)).toEqual({ kind: 'open' });
    expect(await checkAdvert('https://x.zm/closedText', fakeFetch)).toEqual({ kind: 'closed_text' });
    expect(await checkAdvert('https://x.zm/gone', fakeFetch)).toEqual({ kind: 'missing', status: 404 });
    expect(await checkAdvert('https://x.zm/timeout', fakeFetch)).toEqual({ kind: 'unreachable', reason: 'timeout' });
    expect(await checkAdvert('https://x.zm/serverError', fakeFetch)).toEqual({ kind: 'unreachable', reason: 'http_error' });
  });

  it('ignores closed wording far down the page (related-job widgets)', async () => {
    expect(await checkAdvert('https://x.zm/closedLow', fakeFetch)).toEqual({ kind: 'open' });
  });
});

describe.runIf(enabled)('checkListings against Postgres as levav_app', () => {
  let poster = '';
  let orgId = '';
  const ids: Record<string, string> = {};

  async function curated(key: string, extra: { closesAt?: string; misses?: number } = {}) {
    const url = `https://adverts.example.zm/${key.replace(/\d+$/, '')}`;
    const { rows } = await admin!.query<{ id: string }>(
      `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category, employment_type, work_mode,
         seniority, apply_method, apply_url, source_url, source_name, status, published_at, expires_at, closes_at, source_misses)
       values ('curated', $1, 'Test Ltd', $2, 'Prepare monthly accounts and reconcile ledgers for a growing Lusaka distributor every month.',
         'accounting-finance', 'full_time', 'on_site', 'mid', 'external_url', $3, $3, 'Test source', 'open', now(), now() + interval '30 days', $4, $5)
       returning id`,
      [poster, `Accountant ${key}`, url, extra.closesAt ?? null, extra.misses ?? 0],
    );
    ids[key] = rows[0]!.id;
  }

  beforeAll(async () => {
    const { rows } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [`fresh-${crypto.randomUUID().slice(0, 8)}@example.com`]);
    poster = rows[0]!.id;
    // Only this test's listings may be due: push every other open curated listing to the back of the queue.
    await admin!.query(`update public.jobs set source_checked_at = now() + interval '1 day' where source = 'curated' and status = 'open'`);
    await curated('open');
    await curated('closedText');
    await curated('gone1');
    await curated('gone2', { misses: 1 });
    await curated('timeout', { misses: 1 });
    await curated('lapsed', { closesAt: new Date(Date.now() - 86_400_000).toISOString() });
    const org = await admin!.query<{ id: string }>(`insert into public.organizations (name, organization_type, verification_status) values ('Employer Ltd', 'company', 'verified') returning id`);
    orgId = org.rows[0]!.id;
    const emp = await admin!.query<{ id: string }>(
      `insert into public.jobs (source, organization_id, posted_by_user_id, employer_name, title, description, category, employment_type, work_mode,
         seniority, apply_method, status, published_at, expires_at, closes_at)
       values ('employer', $1, $2, 'Employer Ltd', 'Driver', 'Drive the company vehicles safely and keep the log books in order every single day.',
         'logistics-transport', 'full_time', 'on_site', 'entry', 'levav', 'open', now(), now() + interval '30 days', now() - interval '1 day') returning id`,
      [orgId, poster],
    );
    ids.employer = emp.rows[0]!.id;
  });
  afterAll(async () => { await admin?.end(); });

  it('closes what is clearly gone and leaves the rest', async () => {
    // Exactly this test's five listings are due (never checked); the lapsed one closes by date first.
    const result = await checkListings({ fetcher: fakeFetch, limit: 5 });
    expect(result).toMatchObject({ checked: 5, closedByDate: 1, closed: 2, missingOnce: 1, unreachable: 1, stillOpen: 1 });

    const { rows } = await admin!.query<{ id: string; status: string; review_note: string | null; source_misses: number; source_checked_at: Date | null }>(
      `select id, status, review_note, source_misses, source_checked_at from public.jobs where id = any($1)`, [Object.values(ids)]);
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
    expect(byId[ids.open!]).toMatchObject({ status: 'open', source_misses: 0 });
    expect(byId[ids.open!]!.source_checked_at).not.toBeNull();
    expect(byId[ids.closedText!]).toMatchObject({ status: 'closed', review_note: AUTO_CLOSED.advertClosed });
    expect(byId[ids.gone1!]).toMatchObject({ status: 'open', source_misses: 1 });
    expect(byId[ids.gone2!]).toMatchObject({ status: 'closed', review_note: AUTO_CLOSED.advertMissing });
    expect(byId[ids.timeout!]).toMatchObject({ status: 'open', source_misses: 1 });
    expect(byId[ids.lapsed!]).toMatchObject({ status: 'closed', review_note: AUTO_CLOSED.closingDate });
    // Employers close their own listings.
    expect(byId[ids.employer!]).toMatchObject({ status: 'open' });
  });

  it('records each automatic close with no human actor, and the database allows that only for auto-close', async () => {
    const { rows } = await admin!.query(
      `select actor_user_id, detail->>'reason' as reason from public.job_audit_log where action = 'job.auto_close' and entity_id = any($1) order by reason`,
      [[ids.closedText, ids.gone2, ids.lapsed]],
    );
    expect(rows).toEqual([
      { actor_user_id: null, reason: 'advert_closed' },
      { actor_user_id: null, reason: 'advert_missing' },
      { actor_user_id: null, reason: 'closing_date' },
    ]);
    await expect(admin!.query(
      `insert into public.job_audit_log (actor_user_id, action, entity_type, entity_id) values (null, 'job.curate', 'job', $1)`, [ids.open],
    )).rejects.toThrow(/job_audit_actor_required/);
  });

  it('a second 404 on the next run closes the listing that missed once', async () => {
    await admin!.query(`update public.jobs set source_checked_at = now() - interval '2 days' where id = $1`, [ids.gone1]);
    await checkListings({ fetcher: fakeFetch, limit: 1 });
    const { rows } = await admin!.query(`select status from public.jobs where id = $1`, [ids.gone1]);
    expect(rows[0].status).toBe('closed');
  });
});
