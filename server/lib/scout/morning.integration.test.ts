/**
 * PDR-0030 morning scout against a real, fully migrated Postgres as levav_app.
 * A local server plays a jobs feed, adverts and robots.txt; the AI is a fake.
 * Tested: a slot discovers from a jobs-only feed without AI, the next slot reads
 * queued adverts into pending drafts, robots.txt is obeyed, usage is recorded
 * as the system, publishing marks the draft done, Skip keeps it from returning,
 * nothing is published by the scout itself, and the queue is admin only.
 * Review fixes (DEFECTS_FOUND on 5d73872): a site error is retried, a redirect
 * into a disallowed path is refused, overlapping slots pay once, a post is
 * published once and the record matches, Skip wins over a slot, stuck rows
 * are retired, and Levav's own limit gives the source its turn back.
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
    // The hiring system's address is played by the local server too.
    fetchPage: (url: string, options: { timeoutMs?: number; json?: boolean } = {}) =>
      real.fetchPage(url.replace('https://boards-api.greenhouse.io', (globalThis as { __base?: string }).__base ?? ''), { ...options, allowLoopbackForTests: true }),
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
      const vacancy = (title: string) => ({ title, employerName: 'Kafue Water', summary: 'Keep the records of the water utility in order, prepare monthly reports and support the finance team with filing.', skills: ['Filing'], category: 'administration', employmentType: 'full_time', workMode: 'on_site', seniority: 'entry', province: 'Lusaka', applyBy: 'link', applyUrl: null, salaryMentioned: false });
      if (prompt.includes('TWO POSTS')) return { data: { vacancies: [vacancy('Accountant'), vacancy('Driver')] }, usage: { promptTokens: 1200, completionTokens: 300 } };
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
  const hits = { flaky: 0 };
  /** Isolates a test: no active source, nothing waiting in the queue. */
  const reset = async () => {
    await admin!.query(`update public.job_sources set active = false`);
    await admin!.query(`update public.job_drafts set status = 'skipped' where status in ('queued', 'pending')`);
  };
  const queueRow = async (path: string) => {
    const { rows } = await admin!.query<{ id: string }>(`insert into public.job_drafts (source_name, advert_url, advert_title) values ('Test feed', $1, $2) returning id`, [`${base}${path}`, path]);
    return rows[0]!.id;
  };
  const row = async (id: string) => (await admin!.query(`select status::text, attempts, error_code, drafts from public.job_drafts where id = $1`, [id])).rows[0];
  const advert = (title: string) => `<html><head><title>${title}</title></head><body><h1>${title}</h1><p>Kafue Water invites applications for the position of ${title} in Lusaka. ${'The holder keeps records in good order. '.repeat(5)}</p></body></html>`;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const url = req.url ?? '/';
      if (url === '/robots.txt') {
        res.writeHead(200, { 'content-type': 'text/plain' });
        return res.end('User-agent: *\nDisallow: /private/\n');
      }
      if (url === '/flaky/clerk' && (hits.flaky += 1) === 1) {
        res.writeHead(503);
        return res.end();
      }
      if (url === '/down-feed') {
        res.writeHead(503);
        return res.end();
      }
      if (url === '/hop') {
        res.writeHead(302, { location: '/private/secret' });
        return res.end();
      }
      if (url === '/two') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(`<html><head><title>TWO POSTS</title></head><body><h1>TWO POSTS</h1><p>Kafue Water is hiring an Accountant and a Driver in Lusaka. ${'Both posts keep records in good order. '.repeat(5)}</p></body></html>`);
      }
      if (url === '/slow/clerk') {
        setTimeout(() => {
          res.writeHead(200, { 'content-type': 'text/html' });
          res.end(advert('slow clerk'));
        }, 400);
        return;
      }
      if (url === '/feed2') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        return res.end(`<rss><channel><item><title>Welder</title><link>${base}/job/welder</link></item></channel></rss>`);
      }
      if (url === '/flaky/clerk') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(advert('flaky clerk'));
      }
      if (url === '/feed') {
        res.writeHead(200, { 'content-type': 'application/rss+xml' });
        return res.end(`<rss><channel>${['records-clerk', 'driver', 'cashier', 'storekeeper'].map((slug) => `<item><title>${slug.replace('-', ' ')}</title><link>${base}/job/${slug}</link></item>`).join('')}<item><title>Hidden</title><link>${base}/private/hidden</link></item></channel></rss>`);
      }
      if (url.startsWith('/v1/boards/zambold/jobs')) {
        const one = { id: 77, title: 'Graduate Internship', company_name: 'KoBold Metals Zambia', location: { name: 'Lusaka' }, application_deadline: '2099-01-04T21:59:00Z', content: `&lt;p&gt;${'A year of learning on real projects. '.repeat(6)}&lt;/p&gt;` };
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(url.endsWith('/77') ? one : { jobs: [one, { ...one, id: 78, location: { name: 'Toronto' } }] }));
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
    (globalThis as { __base?: string }).__base = base;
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
    // Fresh rows need no waiting: pressing "Run the scout now" again reads them straight away.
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
    const pending = queue.items.filter((item) => item.status === 'pending');
    expect(pending).toHaveLength(3);
    expect(queue.counts).toMatchObject({ pending: 3, queued: 1 });
    expect(pending[0]!.drafts[0]).toMatchObject({ employerName: 'Kafue Water', salaryMin: null });
  });

  it('publishing a draft through adminCreateCurated marks it done; Skip keeps another from coming back', async () => {
    const asAdmin = scoutRouter.createCaller({ user: adminUser, session: {} });
    const [first, second] = (await asAdmin.queue()).items.filter((item) => item.status === 'pending');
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

  it('a site error is "not this run": the advert stays queued and is read on a later try', async () => {
    await reset();
    const id = await queueRow('/flaky/clerk');
    const first = await runMorningSlot();
    expect(first).toMatchObject({ step: 'read', read: 1, pending: 0, failed: 0 });
    expect(await row(id)).toMatchObject({ status: 'queued', attempts: 1, error_code: 'SCOUT_FETCH_HTTP_ERROR' });
    // Within 90 s nobody re-claims it (the previous try may still be running).
    expect(await runMorningSlot()).toMatchObject({ read: 0 });
    await admin!.query(`update public.job_drafts set updated_at = now() - interval '5 minutes' where id = $1`, [id]);
    expect(await runMorningSlot()).toMatchObject({ step: 'read', read: 1, pending: 1 });
    expect(await row(id)).toMatchObject({ status: 'pending', attempts: 2 });
  });

  it('a redirect into a path robots.txt disallows is refused, and the advert is never read', async () => {
    await reset();
    const id = await queueRow('/hop');
    const before = aiCalls.length;
    await runMorningSlot();
    expect(await row(id)).toMatchObject({ status: 'failed', error_code: 'SCOUT_ROBOTS_DISALLOWED' });
    expect(aiCalls.length).toBe(before);
  });

  it('overlapping slots claim a source once and spend one check between them', async () => {
    await reset();
    await admin!.query(`insert into public.job_sources (name, kind, listing_url, listing_type, jobs_only) values ('Feed two', 'board', $1, 'feed', true)`, [`${base}/feed2`]);
    const since = (await admin!.query(`select now() as t`)).rows[0].t;
    const results = await Promise.all([runMorningSlot(), runMorningSlot()]);
    expect(results.reduce((sum, result) => sum + result.sourcesChecked, 0)).toBe(1);
    const spent = await admin!.query(`select count(*)::int as n from public.ai_usage where user_id is null and feature = 'job_check' and outcome = 'started' and created_at >= $1`, [since]);
    expect(spent.rows[0].n).toBe(1);
    const source = await admin!.query(`select last_checked_at > now() - interval '1 minute' as fresh from public.job_sources where name = 'Feed two'`);
    expect(source.rows[0].fresh).toBe(true);
  });

  it('Levav\'s own daily limit gives the source its turn back instead of using up its day', async () => {
    await reset();
    await admin!.query(`insert into public.job_sources (name, kind, listing_url, listing_type, jobs_only) values ('Feed three', 'board', $1, 'feed', true)`, [`${base}/feed2?three`]);
    await admin!.query(`insert into public.ai_usage (user_id, feature, outcome, model) select null, 'job_check', 'started', 'limit-test' from generate_series(1, 40)`);
    try {
      expect(await runMorningSlot()).toMatchObject({ step: 'discover', stoppedBy: 'SCOUT_LIMIT' });
      const source = await admin!.query(`select last_checked_at from public.job_sources where name = 'Feed three'`);
      expect(source.rows[0].last_checked_at).toBeNull();
    } finally {
      await admin!.query(`delete from public.ai_usage where model = 'limit-test'`);
    }
  });

  it('a page with two posts: each is published once, the queue knows which are live, and the record ends as published', async () => {
    await reset();
    const id = await queueRow('/two');
    await runMorningSlot();
    const asAdmin = scoutRouter.createCaller({ user: adminUser, session: {} });
    const item = (await asAdmin.queue()).items.find((entry) => entry.id === id)!;
    expect(item.drafts.map((draft) => draft.title)).toEqual(['Accountant', 'Driver']);
    const draft = item.drafts[0]!;
    const publish = () => jobsRouter.createCaller({ user: adminUser, session: {} }).adminCreateCurated({
      title: draft.title, description: draft.description, category: draft.category, employmentType: draft.employmentType,
      workMode: draft.workMode, seniority: draft.seniority, province: draft.province ?? undefined, skills: draft.skills,
      applyMethod: 'external_url', applyUrl: item.pageUrl!, employerName: draft.employerName, sourceName: item.sourceName, sourceUrl: item.pageUrl!,
    } as never);
    await publish();
    await expect(publish()).rejects.toMatchObject({ code: 'CONFLICT', message: 'ALREADY_PUBLISHED' });
    const live = await admin!.query(`select count(*)::int as n from public.jobs where source_url = $1`, [item.pageUrl]);
    expect(live.rows[0].n).toBe(1);
    // Still waiting for the second post, and the first shows as live after a reload.
    expect(await row(id)).toMatchObject({ status: 'pending' });
    const again = (await asAdmin.queue()).items.find((entry) => entry.id === id)!;
    expect(again.drafts.map((entry) => entry.published)).toEqual([true, false]);
    // Finishing with Skip records what happened: a post went live.
    expect(await asAdmin.skipDraft({ id })).toMatchObject({ status: 'published' });
  });

  it('a post published with an edited title is still recorded as live, and cannot be published again', async () => {
    await reset();
    const id = await queueRow('/job/records-officer');
    await runMorningSlot();
    const asAdmin = scoutRouter.createCaller({ user: adminUser, session: {} });
    const item = (await asAdmin.queue()).items.find((entry) => entry.id === id)!;
    const draft = item.drafts[0]!;
    const publish = (title: string) => jobsRouter.createCaller({ user: adminUser, session: {} }).adminCreateCurated({
      title, description: draft.description, category: draft.category, employmentType: draft.employmentType,
      workMode: draft.workMode, seniority: draft.seniority, province: draft.province ?? undefined, skills: draft.skills,
      applyMethod: 'external_url', applyUrl: item.pageUrl!, employerName: draft.employerName, sourceName: item.sourceName, sourceUrl: item.pageUrl!,
      scoutDraft: { id, index: 0 },
    } as never);
    await publish(`${draft.title} (Kafue)`);
    expect(await row(id)).toMatchObject({ status: 'published' });
    await expect(publish(draft.title)).rejects.toMatchObject({ code: 'CONFLICT', message: 'ALREADY_PUBLISHED' });
    const live = await admin!.query(`select count(*)::int as n from public.jobs where source_url = $1`, [item.pageUrl]);
    expect(live.rows[0].n).toBe(1);
  });

  it('an admin\'s Skip wins over a slot that is reading the same advert', async () => {
    await reset();
    const id = await queueRow('/slow/clerk');
    const slot = runMorningSlot();
    await new Promise((resolve) => setTimeout(resolve, 150));
    await scoutRouter.createCaller({ user: adminUser, session: {} }).skipDraft({ id });
    await slot;
    expect(await row(id)).toMatchObject({ status: 'skipped' });
  });

  it('rows left behind by stopped slots are retired, not left "waiting" for ever', async () => {
    await reset();
    const id = await queueRow('/job/stuck');
    await admin!.query(`update public.job_drafts set attempts = 3, updated_at = now() - interval '10 minutes' where id = $1`, [id]);
    await runMorningSlot();
    expect(await row(id)).toMatchObject({ status: 'failed', error_code: 'SCOUT_READ_FAILED' });
  });

  it('a source that is down keeps its retry claim but records the real time it failed', async () => {
    await reset();
    await admin!.query(`insert into public.job_sources (name, kind, listing_url, listing_type, jobs_only) values ('Down feed', 'board', $1, 'feed', true)`, [`${base}/down-feed`]);
    await runMorningSlot();
    const { rows } = await admin!.query(`select last_error, last_error_at > now() - interval '1 minute' as failed_now, last_checked_at < now() - interval '17 hours' as claim_kept from public.job_sources where name = 'Down feed'`);
    expect(rows[0]).toMatchObject({ last_error: 'SCOUT_FETCH_HTTP_ERROR', failed_now: true, claim_kept: true });
  });

  it('with no active source, the run says so', async () => {
    await reset();
    expect(await runMorningSlot()).toMatchObject({ step: 'idle', noSources: true });
  });

  it('the database refuses usage rows without a member except for the scout', async () => {
    await expect(admin!.query(`insert into public.ai_usage (user_id, feature, outcome, model) values (null, 'cv_import', 'started', 'kimi-k3')`))
      .rejects.toThrow(/ai_usage_user_required/);
  });

  it('reads an employer’s hiring system without AI picking, then publishes only what the admin was shown', async () => {
    await reset();
    await admin!.query(`insert into public.job_sources (name, kind, listing_url) values ('KoBold', 'employer', 'https://job-boards.greenhouse.io/zambold')`);
    aiCalls.length = 0;
    expect(await runMorningSlot()).toMatchObject({ step: 'discover', queuedNew: 1 });
    expect(aiCalls).toEqual([]);
    expect(await runMorningSlot()).toMatchObject({ step: 'read', pending: 1 });
    const scout = scoutRouter.createCaller({ user: adminUser } as never);
    const item = (await scout.queue()).items.find((row) => row.advertUrl === 'https://job-boards.greenhouse.io/zambold/jobs/77')!;
    expect(item.drafts[0]).toMatchObject({ title: 'Graduate Internship', employerName: 'KoBold Metals Zambia', applyUrl: item.advertUrl, ready: true });

    const posts = [{ id: item.id, index: 0 }];
    await expect(jobsRouter.createCaller({ user: member } as never).adminPublishReady({ posts })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const jobs = jobsRouter.createCaller({ user: adminUser } as never);
    // A draft with something to check is left for the form, whatever the caller sends.
    await admin!.query(`update public.job_drafts set drafts = jsonb_set(drafts, '{0,warnings}', '["salary_check"]') where id = $1`, [item.id]);
    expect(await jobs.adminPublishReady({ posts })).toEqual({ published: 0, left: 1 });
    await admin!.query(`update public.job_drafts set drafts = jsonb_set(drafts, '{0,warnings}', '[]') where id = $1`, [item.id]);
    // Another admin's Skip wins, and a broken draft never hides what was published.
    await admin!.query(`update public.job_drafts set status = 'skipped' where id = $1`, [item.id]);
    expect(await jobs.adminPublishReady({ posts })).toEqual({ published: 0, left: 1 });
    await admin!.query(`update public.job_drafts set status = 'pending' where id = $1`, [item.id]);
    const broken = (await admin!.query<{ id: string }>(`insert into public.job_drafts (source_name, advert_url, advert_title, status, drafts) values ('X', 'https://x.test/broken', 'Broken', 'pending', '[{"title":"No warnings list"}]') returning id`)).rows[0]!.id;
    expect(await jobs.adminPublishReady({ posts: [{ id: broken, index: 0 }, ...posts, ...posts, { id: crypto.randomUUID(), index: 0 }] })).toEqual({ published: 1, left: 3 });
    const { rows } = await admin!.query(`select j.employer_name, j.apply_url, j.source_name, (select count(*)::int from public.job_audit_log a where a.entity_id = j.id and a.actor_user_id = $2) audits from public.jobs j where j.source_url = $1`, [item.advertUrl, adminUser.userId]);
    expect(rows).toEqual([{ employer_name: 'KoBold Metals Zambia', apply_url: item.advertUrl, source_name: 'KoBold', audits: 1 }]);
    expect((await row(item.id)).status).toBe('published');
  });
});
