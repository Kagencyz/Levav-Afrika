/**
 * PDR-0030 morning scout against a real, fully migrated Postgres as levav_app.
 * A local server plays a jobs feed, adverts and robots.txt; the AI is a fake.
 * Tested: a slot discovers from a jobs-only feed without AI, the next slot reads
 * queued adverts into pending drafts, robots.txt is obeyed, usage is recorded
 * as the system, publishing marks the draft done, Skip keeps it from returning,
 * nothing is published by the scout itself, and the queue is admin only.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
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

vi.mock('./fetchPage.js', async (original) => {
  const real = await original<typeof import('./fetchPage.js')>();
  return {
    ...real,
    checkUrl: (raw: string) => real.checkUrl(raw, { allowLoopbackForTests: true }),
    fetchPage: (url: string, options: { timeoutMs?: number } = {}) => real.fetchPage(url, { ...options, allowLoopbackForTests: true }),
  };
});

const aiCalls: string[] = [];
vi.mock('../ai/kimi.js', async (original) => {
  const real = await original<typeof import('../ai/kimi.js')>();
  return {
    ...real,
    aiConfig: () => ({ enabled: true, apiKey: 'k', baseUrl: 'https://x.test/v1', model: 'kimi-k3' }),
    chatJson: vi.fn(async (_schema: unknown, messages: { content: string }[]) => {
      const prompt = messages.map((m) => m.content).join('\n');
      aiCalls.push(prompt.includes('Links:') ? 'pick' : 'read');
      const title = prompt.match(/<h1>([^<]+)<\/h1>|Page title: ([^\n]+)/)?.[2] ?? 'Clerk';
      return {
        data: { vacancies: [{ title, employerName: 'Kafue Water', summary: 'Keep the records of the water utility in order, prepare monthly reports and support the finance team with filing.', skills: ['Filing'], category: 'administration', employmentType: 'full_time', workMode: 'on_site', seniority: 'entry', province: 'Lusaka', applyBy: 'link', applyUrl: null, salaryMentioned: false }] },
        usage: { promptTokens: 1200, completionTokens: 200 },
      };
    }),
  };
});

import { runMorningSlot } from './morning.js';
import { scoutRouter } from '../../routes/scout.js';
import { jobsRouter } from '../../routes/jobs.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;

describe.runIf(enabled)('morning scout against Postgres as levav_app', () => {
  let server: http.Server;
  let base = '';
  let adminUser: { userId: string; email: string; accessLevel: 'admin' };
  let member: { userId: string; email: string; accessLevel: 'standard' };
  const advert = (title: string) => `<html><head><title>${title}</title></head><body><h1>${title}</h1><p>Kafue Water invites applications for the position of ${title} in Lusaka. ${'The holder keeps records in good order. '.repeat(5)}</p></body></html>`;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = req.url ?? '/';
      if (url === '/robots.txt') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        return res.end('User-agent: *\nDisallow: /private/\n');
      }
      if (url === '/feed') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        return res.end(`<rss><channel>${['records-clerk', 'driver', 'cashier', 'storekeeper'].map((slug) => `<item><title>${slug.replace('-', ' ')}</title><link>${base}/job/${slug}</link></item>`).join('')}<item><title>Hidden</title><link>${base}/private/hidden</link></item></channel></rss>`);
      }
      const job = url.match(/^\/(job|private)\/([a-z-]+)$/);
      if (job) {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(advert(job[2]!.replace('-', ' ')));
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const make = async (level: 'admin' | 'standard') => {
      const email = `morning-${crypto.randomUUID().slice(0, 8)}@example.com`;
      const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
      if (level === 'admin') await admin!.query(`update public.users set access_level = 'admin' where id = $1`, [rows[0]!.id]);
      return { userId: rows[0]!.id, email };
    };
    adminUser = { ...(await make('admin')), accessLevel: 'admin' };
    member = { ...(await make('standard')), accessLevel: 'standard' };
    // Only this test's feed is active.
    await admin!.query(`update public.job_sources set active = false`);
    await admin!.query(`insert into public.job_sources (name, kind, listing_url, listing_type, jobs_only) values ('Test feed', 'board', $1, 'feed', true)`, [`${base}/feed`]);
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await admin?.end();
  });

  it('discovers from a jobs-only feed without the AI, obeying robots.txt', async () => {
    const result = await runMorningSlot();
    expect(result).toMatchObject({ step: 'discover', sourcesChecked: 1, queuedNew: 4 });
    expect(aiCalls).toEqual([]);
    const { rows } = await admin!.query(`select advert_url, status from public.job_drafts order by advert_url`);
    expect(rows.map((row) => row.advert_url)).not.toContain(`${base}/private/hidden`);
    expect(rows.every((row) => row.status === 'queued')).toBe(true);
  });

  it('a later slot reads queued adverts into pending drafts, three at a time, as the system', async () => {
    await admin!.query(`update public.job_drafts set updated_at = now() - interval '5 minutes'`);
    const result = await runMorningSlot();
    expect(result).toMatchObject({ step: 'read', read: 3, pending: 3 });
    const { rows } = await admin!.query(`select status::text, count(*)::int as n from public.job_drafts group by status order by status::text`);
    expect(rows).toEqual([{ status: 'pending', n: 3 }, { status: 'queued', n: 1 }]);
    const usage = await admin!.query(`select feature, outcome, user_id from public.ai_usage where user_id is null order by created_at`);
    expect(usage.rows.length).toBeGreaterThan(0);
    expect(usage.rows.every((row) => row.user_id === null)).toBe(true);
    // The scout never publishes.
    const jobs = await admin!.query(`select count(*)::int as n from public.jobs where source_url like $1`, [`${base}%`]);
    expect(jobs.rows[0].n).toBe(0);
  });

  it('the queue is admin only and shows drafts ready to check', async () => {
    await expect(scoutRouter.createCaller({ user: member, session: {} }).queue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(scoutRouter.createCaller({ user: null, session: {} }).runNow()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    const queue = await scoutRouter.createCaller({ user: adminUser, session: {} }).queue();
    const pending = queue.filter((item) => item.status === 'pending');
    expect(pending).toHaveLength(3);
    expect(pending[0]!.drafts[0]).toMatchObject({ employerName: 'Kafue Water', salaryMin: null });
  });

  it('publishing a draft through adminCreateCurated marks it done; Skip keeps another from coming back', async () => {
    const asAdmin = scoutRouter.createCaller({ user: adminUser, session: {} });
    const [first, second] = (await asAdmin.queue()).filter((item) => item.status === 'pending');
    const draft = first!.drafts[0]!;
    await jobsRouter.createCaller({ user: adminUser, session: {} }).adminCreateCurated({
      title: draft.title, description: draft.description, category: draft.category, employmentType: draft.employmentType,
      workMode: draft.workMode, seniority: draft.seniority, province: draft.province ?? undefined, skills: draft.skills,
      applyMethod: 'external_url', applyUrl: first!.pageUrl!, employerName: draft.employerName, sourceName: first!.sourceName, sourceUrl: first!.pageUrl!,
    } as never);
    await asAdmin.skipDraft({ id: second!.id });
    const { rows } = await admin!.query(`select id, status, decided_by_user_id from public.job_drafts where id = any($1)`, [[first!.id, second!.id]]);
    const byId = Object.fromEntries(rows.map((row) => [row.id, row]));
    expect(byId[first!.id]).toMatchObject({ status: 'published', decided_by_user_id: adminUser.userId });
    expect(byId[second!.id]).toMatchObject({ status: 'skipped', decided_by_user_id: adminUser.userId });
    // Rediscovering the feed finds nothing new: published, skipped and queued adverts are all known.
    await admin!.query(`update public.job_sources set last_checked_at = now() - interval '2 days'`);
    await admin!.query(`update public.job_drafts set status = 'pending' where status = 'queued'`);
    const again = await runMorningSlot();
    expect(again).toMatchObject({ step: 'discover', queuedNew: 0 });
  });

  it('a source that cannot be read records why, instead of looking like "0 new"', async () => {
    await admin!.query(`update public.job_sources set active = false`);
    await admin!.query(`insert into public.job_sources (name, kind, listing_url, listing_type, jobs_only) values ('Gone feed', 'board', $1, 'feed', true)`, [`${base}/missing-feed`]);
    await admin!.query(`update public.job_drafts set status = 'skipped' where status in ('queued', 'pending')`);
    const result = await runMorningSlot();
    expect(result).toMatchObject({ step: 'discover', sourcesChecked: 1, queuedNew: 0 });
    const { rows } = await admin!.query(`select last_error, last_found_count, last_checked_at from public.job_sources where name = 'Gone feed'`);
    expect(rows[0]).toMatchObject({ last_error: 'SCOUT_FETCH_HTTP_ERROR', last_found_count: null });
    expect(rows[0].last_checked_at).not.toBeNull();
  });

  it('the database refuses usage rows without a member except for the scout', async () => {
    await expect(admin!.query(`insert into public.ai_usage (user_id, feature, outcome, model) values (null, 'cv_import', 'started', 'kimi-k3')`))
      .rejects.toThrow(/ai_usage_user_required/);
  });
});
