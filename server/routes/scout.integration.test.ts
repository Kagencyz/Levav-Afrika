/**
 * PDR-0028 job scout against a real, fully migrated Postgres as levav_app.
 * Pages come from a local server (the fetcher's Vitest-only loopback switch);
 * the AI is a fake. What is tested is Levav's side: admin-only access, source
 * management, de-duplication against existing listings, the checks applied to
 * drafts, usage logging and the daily limit — and that nothing is published.
 */
import http from 'node:http';
import type { AddressInfo } from 'node:net';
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

vi.mock('../lib/scout/fetchPage.js', async (original) => {
  const real = await original<typeof import('../lib/scout/fetchPage.js')>();
  return {
    ...real,
    checkUrl: (raw: string) => real.checkUrl(raw, { allowLoopbackForTests: true }),
    fetchPage: (url: string) => real.fetchPage(url, { allowLoopbackForTests: true }),
  };
});

const sentToAi: string[] = [];
let aiMode: 'ok' | 'fail' = 'ok';
vi.mock('../lib/ai/kimi.js', async (original) => {
  const real = await original<typeof import('../lib/ai/kimi.js')>();
  return {
    ...real,
    aiConfig: () => ({ enabled: true, apiKey: 'k', baseUrl: 'https://x.test/v1', model: 'kimi-k3' }),
    chatJson: vi.fn(async (_schema: unknown, messages: { content: string }[]) => {
      const prompt = messages.map((m) => m.content).join('\n');
      sentToAi.push(prompt);
      if (aiMode === 'fail') {
        const error = new real.AiInvalidOutputError('bad');
        error.usage = { promptTokens: 100, completionTokens: 10 };
        throw error;
      }
      if (prompt.includes('Links:')) {
        // Pick every link whose text mentions a job title.
        const adverts = [...prompt.matchAll(/^(\d+)\. (.+?) — /gm)]
          .filter((match) => /officer|accountant|driver/i.test(match[2]!))
          .map((match) => ({ index: Number(match[1]), title: match[2]! }));
        return { data: { adverts }, usage: { promptTokens: 1000, completionTokens: 100 } };
      }
      return {
        data: {
          vacancies: [{
            title: 'Legal Officer', employerName: 'Zambia Qualifications Authority',
            summary: 'You will advise the Authority on legal matters, draft and review contracts, and support compliance with the ZAQA Act.',
            requirements: '- Law degree', skills: ['Contract drafting'], category: 'legal', employmentType: 'full_time',
            workMode: 'on_site', seniority: 'mid', province: 'Lusaka', city: 'Lusaka',
            salaryMin: 99000, salaryMax: null, salaryPeriod: 'month', closingDate: '2099-12-20', applyBy: 'email', applyUrl: null,
          }],
        },
        usage: { promptTokens: 3000, completionTokens: 400 },
      };
    }),
  };
});

import { scoutRouter, SCOUT_LIMITS } from './scout.js';

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;

describe.runIf(enabled)('scout against Postgres as levav_app', () => {
  let server: http.Server;
  let base = '';
  let adminUser: { userId: string; email: string; accessLevel: 'admin' };
  let member: { userId: string; email: string; accessLevel: 'standard' };
  const asAdmin = () => scoutRouter.createCaller({ user: adminUser, session: {} });

  async function person<A extends 'admin' | 'standard'>(accessLevel: A) {
    const email = `scout-${crypto.randomUUID().slice(0, 8)}@example.com`;
    const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
    if (accessLevel === 'admin') await admin!.query(`update public.users set access_level = 'admin' where id = $1`, [rows[0]!.id]);
    return { userId: rows[0]!.id, email, accessLevel };
  }

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/vacancies') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(`<html><body><nav><a href="/about">About us</a></nav>
          <a href="/jobs/legal-officer">Legal Officer</a><a href="/jobs/accountant">Senior Accountant</a>
          <a href="/news/1">Annual report published</a><a href="/jobs/driver">Driver (already listed)</a></body></html>`);
      }
      if (req.url === '/jobs/legal-officer' || req.url === '/jobs/driver') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(`<html><title>Legal Officer</title><body><h1>ZAMBIA QUALIFICATIONS AUTHORITY</h1>
          <p>Employment opportunity: Legal Officer, Lusaka. Advise the Authority on legal matters and contracts.</p>
          <p>Send your application to recruitments@zaqa.gov.zm, phone 0977 123456. Closing date 20 December 2099.</p></body></html>`);
      }
      if (req.url === '/empty') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end('<html><body><p>Hi</p></body></html>');
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    adminUser = await person('admin');
    member = await person('standard');
    // An existing Levav listing whose source is the "driver" advert: must be hidden from checks.
    await admin!.query(
      `insert into public.jobs (source, posted_by_user_id, employer_name, title, description, category, employment_type, work_mode,
         seniority, apply_method, apply_url, source_url, source_name, status, expires_at)
       values ('curated', $1, 'ZAQA', 'Driver', 'Drive the Authority''s vehicles safely and keep the log books in order every day.', 'logistics-transport',
         'full_time', 'on_site', 'entry', 'external_url', $2, $2, 'ZAQA', 'open', now() + interval '30 days')`,
      [adminUser.userId, `${base}/jobs/driver`],
    );
  });
  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await admin?.end();
  });

  it('is admin only', async () => {
    const asMember = scoutRouter.createCaller({ user: member, session: {} });
    await expect(asMember.sources()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(asMember.readVacancy({ url: 'https://example.com/job' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(scoutRouter.createCaller({ user: null, session: {} }).checkSource({ sourceId: crypto.randomUUID() }))
      .rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('lists the seeded sources and saves new ones, refusing private or duplicate addresses', async () => {
    const seeded = await asAdmin().sources();
    expect(seeded.map((source) => source.name)).toContain('Zambia Qualifications Authority');
    await expect(asAdmin().saveSource({ name: 'Metadata', kind: 'board', listingUrl: 'http://169.254.169.254/', active: true }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'SCOUT_FETCH_BLOCKED_HOST' });
    await expect(asAdmin().saveSource({ name: 'Dup', kind: 'board', listingUrl: 'https://gozambiajobs.com/', active: true }))
      .rejects.toMatchObject({ code: 'CONFLICT' });
    const { rows } = await admin!.query(`select grantee, privilege_type from information_schema.role_table_grants where table_name = 'job_sources' and grantee in ('anon','authenticated','levav_app') order by 1, 2`);
    expect(rows).toEqual([
      { grantee: 'levav_app', privilege_type: 'INSERT' },
      { grantee: 'levav_app', privilege_type: 'SELECT' },
      { grantee: 'levav_app', privilege_type: 'UPDATE' },
    ]);
  });

  it('checks a source: picks adverts, hides ones already on Levav, records the check and its cost', async () => {
    const { rows } = await admin!.query<{ id: string }>(
      `insert into public.job_sources (name, kind, listing_url) values ('Test authority', 'government', $1) returning id`, [`${base}/vacancies`]);
    const sourceId = rows[0]!.id;
    const result = await asAdmin().checkSource({ sourceId });
    expect(result.adverts.map((advert) => advert.url)).toEqual([`${base}/jobs/legal-officer`, `${base}/jobs/accountant`]);
    expect(result.alreadyListedCount).toBe(1);
    expect(sentToAi.at(-1)).not.toContain('/jobs/driver');
    const { rows: [source] } = await admin!.query(`select last_found_count, last_checked_at from public.job_sources where id = $1`, [sourceId]);
    expect(source).toMatchObject({ last_found_count: 2 });
    expect(source.last_checked_at).not.toBeNull();
    const { rows: usage } = await admin!.query(
      `select outcome, cost_micro_usd from public.ai_usage where user_id = $1 and feature = 'job_check' order by created_at`, [adminUser.userId]);
    expect(usage.map((row) => row.outcome)).toEqual(['started', 'ok']);
    expect(usage[1].cost_micro_usd).toBeGreaterThan(0);
  });

  it('reads an advert into a checked draft without publishing anything', async () => {
    const jobsBefore = await admin!.query(`select count(*)::int as n from public.jobs`);
    const result = await asAdmin().readVacancy({ url: `${base}/jobs/legal-officer` });
    const [draft] = result.drafts;
    expect(draft).toMatchObject({
      title: 'Legal Officer', employerName: 'Zambia Qualifications Authority', applyMethod: 'email',
      applyEmail: 'recruitments@zaqa.gov.zm', salaryMin: null, closesAt: '2099-12-20', closed: false,
    });
    expect(draft!.warnings).toContain('salary_removed');
    expect(result.alreadyListed).toBe(false);
    // Contact details never reach the AI (PDR-0026 §3).
    expect(sentToAi.at(-1)).not.toContain('recruitments@zaqa.gov.zm');
    expect(sentToAi.at(-1)).not.toContain('0977 123456');
    const jobsAfter = await admin!.query(`select count(*)::int as n from public.jobs`);
    expect(jobsAfter.rows[0].n).toBe(jobsBefore.rows[0].n);
  });

  it('says when an advert is already listed, and refuses pages with no text or private addresses', async () => {
    expect((await asAdmin().readVacancy({ url: `${base}/jobs/driver` })).alreadyListed).toBe(true);
    await expect(asAdmin().readVacancy({ url: `${base}/empty` })).rejects.toMatchObject({ message: 'SCOUT_NO_TEXT' });
    await expect(asAdmin().readVacancy({ url: 'http://10.0.0.1/' })).rejects.toMatchObject({ message: 'SCOUT_FETCH_BLOCKED_HOST' });
  });

  it('logs failed AI reads with their tokens', async () => {
    aiMode = 'fail';
    await expect(asAdmin().readVacancy({ url: `${base}/jobs/legal-officer` })).rejects.toMatchObject({ message: 'SCOUT_READ_FAILED' });
    aiMode = 'ok';
    const { rows } = await admin!.query(
      `select outcome, prompt_tokens from public.ai_usage where user_id = $1 order by created_at desc limit 1`, [adminUser.userId]);
    expect(rows[0]).toMatchObject({ outcome: 'invalid_output', prompt_tokens: 100 });
  });

  it('stops at 80 reads a day, parallel requests cannot overrun it, and checks keep their own 40', async () => {
    const { rows: [used] } = await admin!.query<{ n: number }>(
      `select count(*)::int as n from public.ai_usage where user_id = $1 and feature = 'job_read' and outcome = 'started'`, [adminUser.userId]);
    const left = SCOUT_LIMITS.job_read - used!.n;
    await admin!.query(
      `insert into public.ai_usage (user_id, feature, outcome, model) select $1, 'job_read', 'started', 'kimi-k3' from generate_series(1, $2)`,
      [adminUser.userId, left - 2],
    );
    const attempts = await Promise.allSettled(Array.from({ length: 5 }, () => asAdmin().readVacancy({ url: `${base}/jobs/legal-officer` })));
    expect(attempts.filter((attempt) => attempt.status === 'fulfilled')).toHaveLength(2);
    expect(attempts.filter((attempt) => attempt.status === 'rejected' && (attempt.reason as { message?: string }).message === 'SCOUT_LIMIT')).toHaveLength(3);
    const status = await asAdmin().status();
    expect(status.readsLeft).toBe(0);
    expect(status.checksLeft).toBe(SCOUT_LIMITS.job_check - 1);
    expect(SCOUT_LIMITS).toEqual({ job_check: 40, job_read: 80 });
  });
});
