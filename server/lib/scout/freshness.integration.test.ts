/**
 * PDR-0029 listing freshness against a real, fully migrated Postgres as levav_app.
 * Advert pages come from a fake fetcher. Tested: only firm signals close a
 * listing; the closing day counts as open; two strikes need 20 hours between
 * them and survive duplicate runs; unreachable sites never close and are shown
 * as not reached; employer listings are untouched; every close is audited.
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

const pages: Record<string, () => ReturnType<typeof fetchPage>> = {
  open: async () => html('<h1>Accountant</h1>'),
  // Ordinary advert wording that once looked like "closed" to a text rule: must stay open.
  wording: async () => html('<p>This position is not open to non-Zambian citizens.</p><aside>Clerk - this vacancy has expired</aside>'),
  gone: async () => { throw new FetchRefusedError('http_error', 'gone', 404); },
  timeout: async () => { throw new FetchRefusedError('timeout', 'slow'); },
  serverError: async () => { throw new FetchRefusedError('http_error', 'oops', 503); },
};
let override: Record<string, keyof typeof pages> = {};
const fakeFetch = (async (url: string) => {
  const key = url.split('/').pop()!;
  const page = pages[override[key] ?? key.replace(/\d+$/, '')];
  if (!page) throw new Error(`no fake page for ${url}`);
  return page();
}) as typeof fetchPage;

describe('checkAdvert', () => {
  it('only asks whether the page is there', async () => {
    expect(await checkAdvert('https://x.zm/open', fakeFetch)).toEqual({ kind: 'reachable' });
    expect(await checkAdvert('https://x.zm/wording', fakeFetch)).toEqual({ kind: 'reachable' });
    expect(await checkAdvert('https://x.zm/gone', fakeFetch)).toEqual({ kind: 'missing', status: 404 });
    expect(await checkAdvert('https://x.zm/timeout', fakeFetch)).toEqual({ kind: 'unreachable', reason: 'timeout' });
    expect(await checkAdvert('https://x.zm/serverError', fakeFetch)).toEqual({ kind: 'unreachable', reason: 'http_error' });
  });
});

describe.runIf(enabled)('checkListings against Postgres as levav_app', () => {
  let poster = '';
  const ids: Record<string, string> = {};
  const DAY = 86_400_000;

  async function curated(key: string, extra: { closesAt?: Date } = {}) {
    const { rows } = await admin!.query<{ id: string }>(
      `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category, employment_type, work_mode,
         seniority, apply_method, apply_url, source_url, source_name, status, published_at, expires_at, closes_at)
       values ('curated', $1, 'Test Ltd', $2, 'Prepare monthly accounts and reconcile ledgers for a growing Lusaka distributor every month.',
         'accounting-finance', 'full_time', 'on_site', 'mid', 'external_url', $3, $3, 'Test source', 'open', now(), now() + interval '30 days', $4)
       returning id`,
      [poster, `Accountant ${key}`, `https://adverts.example.zm/${key}`, extra.closesAt?.toISOString() ?? null],
    );
    ids[key] = rows[0]!.id;
  }
  const row = async (key: string) => (await admin!.query(
    `select status, review_note, source_misses, source_checked_at, source_attempted_at from public.jobs where id = $1`, [ids[key]])).rows[0];
  /** Make only these listings due, in this order. */
  async function dueOnly(keys: string[]) {
    await admin!.query(`update public.jobs set source_attempted_at = now() + interval '1 day' where source = 'curated' and status = 'open'`);
    for (const [i, key] of keys.entries()) {
      await admin!.query(`update public.jobs set source_attempted_at = now() - interval '10 days' + make_interval(secs => $2) where id = $1`, [ids[key], i]);
    }
  }
  const run = (keys: string[]) => checkListings({ fetcher: fakeFetch, limit: Math.max(keys.length, 1) });

  beforeAll(async () => {
    const { rows } = await admin!.query<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [`fresh-${crypto.randomUUID().slice(0, 8)}@example.com`]);
    poster = rows[0]!.id;
    // Stored the way JobForm writes a closing date from a Lusaka browser: 23:59:59 local (21:59:59Z).
    const endOfDayLusaka = (offsetDays: number) => {
      const day = new Date(Date.now() + offsetDays * DAY + 2 * 3_600_000).toISOString().slice(0, 10);
      return new Date(`${day}T21:59:59Z`);
    };
    await curated('open1');
    await curated('wording1');
    await curated('gone1');
    await curated('timeout1');
    await curated('today1', { closesAt: endOfDayLusaka(0) > new Date() ? endOfDayLusaka(0) : endOfDayLusaka(1) });
    await curated('yesterday1', { closesAt: endOfDayLusaka(-1) });
    const org = await admin!.query<{ id: string }>(`insert into public.organizations (name, organization_type, verification_status) values ('Employer Ltd', 'company', 'verified') returning id`);
    const emp = await admin!.query<{ id: string }>(
      `insert into public.jobs (source, organization_id, posted_by_user_id, employer_name, title, description, category, employment_type, work_mode,
         seniority, apply_method, status, published_at, expires_at, closes_at)
       values ('employer', $1, $2, 'Employer Ltd', 'Driver', 'Drive the company vehicles safely and keep the log books in order every single day.',
         'logistics-transport', 'full_time', 'on_site', 'entry', 'levav', 'open', now(), now() + interval '30 days', now() - interval '3 days') returning id`,
      [org.rows[0]!.id, poster],
    );
    ids.employer = emp.rows[0]!.id;
  });
  afterAll(async () => { await admin?.end(); });

  it('keeps a listing open until the end of its closing day (as the form stores it) and closes it after', async () => {
    await dueOnly([]);
    const result = await checkListings({ fetcher: fakeFetch, limit: 0 });
    expect(result.closedByDate).toBeGreaterThanOrEqual(1);
    expect(await row('today1')).toMatchObject({ status: 'open' });
    expect(await row('yesterday1')).toMatchObject({ status: 'closed', review_note: AUTO_CLOSED.closingDate });
    // Employers close their own listings, even past their closing date.
    expect((await admin!.query(`select status from public.jobs where id = $1`, [ids.employer])).rows[0].status).toBe('open');
  });

  it('never closes because of wording, a slow site or a server error', async () => {
    await dueOnly(['open1', 'wording1', 'timeout1']);
    const result = await run(['open1', 'wording1', 'timeout1']);
    expect(result).toMatchObject({ checked: 3, stillOpen: 2, unreachable: 1, closed: 0 });
    expect(await row('wording1')).toMatchObject({ status: 'open', source_misses: 0 });
    const slow = await row('timeout1');
    expect(slow).toMatchObject({ status: 'open', source_checked_at: null });
    expect(slow.source_attempted_at).not.toBeNull(); // the desk shows "could not reach", not "checked"
  });

  it('needs two missing-page verdicts at least 20 hours apart; duplicate runs do not count', async () => {
    await dueOnly(['gone1']);
    expect((await run(['gone1'])).missingOnce).toBe(1);
    const first = await row('gone1');
    expect(first).toMatchObject({ status: 'open', source_misses: 1 });
    // The same cron delivered again moments later, twice at once.
    await dueOnly(['gone1']);
    await Promise.all([run(['gone1']), run(['gone1'])]);
    const again = await row('gone1');
    expect(again).toMatchObject({ status: 'open', source_misses: 1 }); // the desk shows 'not found', not 'could not reach'
    expect(new Date(again.source_checked_at).getTime()).toBe(new Date(first.source_checked_at).getTime());
    // A day later: the second strike closes it, once.
    await admin!.query(`update public.jobs set source_checked_at = now() - interval '21 hours' where id = $1`, [ids.gone1]);
    await dueOnly(['gone1']);
    await Promise.all([run(['gone1']), run(['gone1'])]);
    expect(await row('gone1')).toMatchObject({ status: 'closed', review_note: AUTO_CLOSED.advertMissing });
    const audits = await admin!.query(`select count(*)::int as n from public.job_audit_log where action = 'job.auto_close' and entity_id = $1`, [ids.gone1]);
    expect(audits.rows[0].n).toBe(1);
  });

  it('an unreachable check in between breaks the run of misses', async () => {
    await curated('flaky1');
    override = { flaky1: 'gone' };
    await dueOnly(['flaky1']);
    await run(['flaky1']);
    override = { flaky1: 'timeout' };
    await dueOnly(['flaky1']);
    await run(['flaky1']);
    expect(await row('flaky1')).toMatchObject({ source_misses: 0 });
    await admin!.query(`update public.jobs set source_checked_at = now() - interval '2 days' where id = $1`, [ids.flaky1]);
    override = { flaky1: 'gone' };
    await dueOnly(['flaky1']);
    await run(['flaky1']);
    expect(await row('flaky1')).toMatchObject({ status: 'open', source_misses: 1 });
    override = {};
  });

  it('audits each automatic close with no human actor, and the database allows that only for auto-close', async () => {
    const { rows } = await admin!.query(
      `select actor_user_id, detail->>'reason' as reason from public.job_audit_log where action = 'job.auto_close' and entity_id = any($1) order by reason`,
      [[ids.gone1, ids.yesterday1]],
    );
    expect(rows).toEqual([
      { actor_user_id: null, reason: 'advert_missing' },
      { actor_user_id: null, reason: 'closing_date' },
    ]);
    await expect(admin!.query(
      `insert into public.job_audit_log (actor_user_id, action, entity_type, entity_id) values (null, 'job.curate', 'job', $1)`, [ids.open1],
    )).rejects.toThrow(/job_audit_actor_required/);
  });
});
