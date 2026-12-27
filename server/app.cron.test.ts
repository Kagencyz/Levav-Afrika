/** Scheduled endpoints (vercel.json crons) are closed unless Vercel presents CRON_SECRET. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('./lib/scout/freshness.js', () => ({ checkListings: vi.fn(async () => ({ checked: 0 })) }));
vi.mock('./lib/evidence/pipeline.js', () => ({ processEvents: vi.fn(async () => ({ processed: 0 })) }));

vi.mock('./lib/jobAlerts/service.js', () => ({ runJobAlerts: vi.fn(async () => ({ sent: 0 })), stopAlert: vi.fn(), refuseAlert: vi.fn(), stopByKey: vi.fn(), createAlert: vi.fn(), openAlert: vi.fn(), startAlert: vi.fn(), setAlertFrequency: vi.fn(), alertsEnabled: vi.fn() }));

let app: typeof import('./app.js').app;

beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://unused@localhost/unused',
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'test',
    CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  });
  ({ app } = await import('./app.js'));
});
afterEach(() => { delete process.env.CRON_SECRET; });

const call = (path: string, init: RequestInit = {}) => app.fetch(new Request(`http://localhost${path}`, init));

describe.each(['/api/internal/check-listings', '/api/internal/drain-events', '/api/internal/job-alerts'])('%s', (path) => {
  it('is disabled when no secret is configured, even with a header', async () => {
    expect((await call(path)).status).toBe(503);
    expect((await call(path, { headers: { authorization: 'Bearer anything' } })).status).toBe(503);
  });

  it('refuses a missing, wrong, same-length or bare secret, and Vercel headers alone', async () => {
    process.env.CRON_SECRET = 's3cret-value';
    for (const authorization of [undefined, 'Bearer wrong', 'Bearer s3cret-valuX', 's3cret-value', 'bearer s3cret-value']) {
      const response = await call(path, { headers: authorization ? { authorization } : {} });
      expect(response.status).toBe(403);
    }
    expect((await call(path, { headers: { 'x-vercel-cron': '1', 'user-agent': 'vercel-cron/1.0' } })).status).toBe(403);
  });

  it('runs with the right bearer', async () => {
    process.env.CRON_SECRET = 's3cret-value';
    expect((await call(path, { headers: { authorization: 'Bearer s3cret-value' } })).status).toBe(200);
  });
});

describe('the unsubscribe address in alert emails', () => {
  const path = `/api/job-alerts/stop/${'a'.repeat(43)}`;
  it('stops on the mail app\'s request, and only leads to the page when it is opened', async () => {
    const { stopByKey } = await import('./lib/jobAlerts/service.js');
    const opened = await call(path);
    expect(opened.status).toBe(302);
    expect(opened.headers.get('location')).toBe(`/job-alerts/manage#stop.${'a'.repeat(43)}`);
    expect(stopByKey).not.toHaveBeenCalled();
    expect((await call(path, { method: 'POST', body: 'List-Unsubscribe=One-Click', headers: { 'content-type': 'application/x-www-form-urlencoded' } })).status).toBe(200);
    expect(stopByKey).toHaveBeenCalledWith('a'.repeat(43));
  });
});
