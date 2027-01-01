import { env } from './lib/env.js';
import { Hono, type Context } from 'hono';
import { desc } from 'drizzle-orm';
import { cors } from 'hono/cors';
import { fetchRequestHandler } from '@trpc/server/adapters/fetch';
import { appRouter } from './router.js';
import { createContext } from './context.js';
import { buildAuthCookie } from './lib/jwt.js';
import { timingSafeEqual } from 'node:crypto';
import { processEvents } from './lib/evidence/pipeline.js';
import { checkListings } from './lib/scout/freshness.js';
import { fillDetails } from './lib/scout/details.js';
import { runMorningSlot } from './lib/scout/morning.js';
import { handleWebhook, reconcile } from './lib/payments/service.js';
import { paymentProvider } from './lib/payments/provider.js';
import { db } from '../db/connection.js';
import { jobs } from '../db/schema.js';
import { clearEndedAttempts } from './lib/authLimit.js';
import { jobPreview, wantsPreview } from './lib/jobPreview.js';
import { cvFor } from './lib/cv/cvData.js';
import { cvFileName, cvPdf, letterFileName, letterPdf } from './lib/cv/pdf.js';
import { runJobAlerts, stopByKey } from './lib/jobAlerts/service.js';
import { publiclyVisible } from './lib/jobsQuery.js';
import { PUBLIC_PAGES, SITE } from './lib/publicPages.js';
import { certificateFor } from './lib/certificateImage.js';
import { photoForViewer } from './lib/talentPhotoServe.js';
import { sampleForViewer } from './lib/quickworkShowcase.js';

export const app = new Hono();

// CORS — scoped to configured origins, never '*'. credentials: true is
// required for the httpOnly auth cookie to be sent/accepted cross-origin
// (e.g. a preview deployment on a different subdomain); the frontend and
// API are same-origin in production, where this is a no-op safety net.
app.use('*', cors({
  origin: env.CORS_ORIGINS,
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
}));

// Answers can hold a person's details, so nothing between us and them may keep a copy unless a route says so.
app.use('/api/*', async (c, next) => {
  await next();
  if (!c.res.headers.has('cache-control')) c.header('Cache-Control', 'private, no-store');
});

// Health check
const healthResponse = () => ({
  status: 'ok' as const,
  time: new Date().toISOString(),
  authProviderHost: new URL(env.SUPABASE_URL).hostname,
});
app.get('/health', (c) => c.json(healthResponse()));
// Vercel preserves the original /api path when rewriting to api/index.
app.get('/api/health', (c) => c.json(healthResponse()));

// tRPC handler
app.all('/api/trpc/*', async (c) => {
  const req = c.req.raw;
  const response = await fetchRequestHandler({
    endpoint: '/api/trpc',
    req,
    router: appRouter,
    createContext: async () => createContext(req),
    responseMeta({ ctx }) {
      if (ctx?.session.setToken) {
        return { headers: new Headers({ 'Set-Cookie': buildAuthCookie(ctx.session.setToken) }) };
      }
      if (ctx?.session.clearToken) {
        return { headers: new Headers({ 'Set-Cookie': buildAuthCookie(null) }) };
      }
      return {};
    },
  });

  return response;
});

// Scheduled jobs (vercel.json crons). Vercel sends CRON_SECRET as a bearer
// token; without the secret configured the endpoints are disabled, not open.
function cronRefusal(authorization: string | undefined): { error: string; status: 503 | 403 } | null {
  const secret = process.env.CRON_SECRET;
  if (!secret) return { error: 'disabled', status: 503 };
  const given = Buffer.from(authorization ?? '');
  const expected = Buffer.from(`Bearer ${secret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { error: 'forbidden', status: 403 };
  return null;
}

// PDR-0034: Lenco payment notifications. Only signed payloads are read (X-Lenco-Signature);
// each is recorded once and its status is confirmed with Lenco before it is applied.
const WEBHOOK_MAX_BYTES = 64 * 1024;
app.post('/api/webhooks/lenco', async (c) => {
  const declared = Number(c.req.header('content-length') ?? '0');
  if (declared > WEBHOOK_MAX_BYTES) return c.json({ error: 'too_large' }, 413);
  const raw = await c.req.text();
  if (raw.length > WEBHOOK_MAX_BYTES) return c.json({ error: 'too_large' }, 413);
  try {
    const result = await handleWebhook(raw, c.req.header('x-lenco-signature'));
    return c.json({ outcome: result.outcome }, result.httpStatus);
  } catch (error) {
    // Never log the message: database errors quote the payload, which carries phone numbers.
    console.error('[payments] webhook failed', error instanceof Error ? error.name : 'unknown');
    // 500 asks Lenco to retry later; nothing was half-applied (every step is idempotent).
    return c.json({ error: 'retry' }, 500);
  }
});

// PDR-0035: a talent's photo, for signed-in members who can see that person's card.
// Same 404 for every refusal. The ?v= version makes a matching URL safe to cache for a year.
app.get('/api/talent-photo/:talentId', async (c) => {
  const { user } = await createContext(c.req.raw);
  return memberPicture(c, await photoForViewer(c.req.param('talentId'), user ? { userId: user.userId, accessLevel: user.accessLevel } : null));
});

// PDR-0067: a picture of a talent's work, under the same rules as their photo.
app.get('/api/work-sample/:id', async (c) => {
  const { user } = await createContext(c.req.raw);
  const size = c.req.query('size') === 'thumb' ? 'thumb' : 'full';
  return memberPicture(c, await sampleForViewer(c.req.param('id'), size, user ? { userId: user.userId, accessLevel: user.accessLevel } : null), size);
});

function memberPicture(c: Context, photo: { image: Buffer; sha256: string } | null, size = '') {
  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Cross-Origin-Resource-Policy': 'same-origin',
    Vary: 'Cookie',
  };
  if (!photo) return c.body(null, 404, { ...headers, 'Cache-Control': 'no-store' });
  const etag = `"${photo.sha256.slice(0, 32)}${size}"`;
  const current = c.req.query('v') === photo.sha256.slice(0, 16);
  headers['Cache-Control'] = current ? 'private, max-age=31536000, immutable' : 'private, no-cache';
  headers.ETag = etag;
  if (c.req.header('if-none-match') === etag) return c.body(null, 304, headers);
  return c.body(new Uint8Array(photo.image), 200, { ...headers, 'Content-Type': 'image/webp', 'Content-Length': String(photo.image.byteLength) });
}

// PDR-0054: a certificate waiting to be looked at, for its owner and admins only. Never kept by the browser.
app.get('/api/certificate/:educationId', async (c) => {
  const { user } = await createContext(c.req.raw);
  const image = await certificateFor(c.req.param('educationId'), user ? { userId: user.userId, accessLevel: user.accessLevel } : null);
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cross-Origin-Resource-Policy': 'same-origin' };
  if (!image) return c.body(null, 404, headers);
  return c.body(new Uint8Array(image), 200, { ...headers, 'Content-Type': 'image/webp', 'Content-Length': String(image.byteLength) });
});

// PDR-0052: the signed-in member's own CV, exactly as an employer receives it. Never anyone else's.
app.get('/api/my-cv', async (c) => {
  const { user } = await createContext(c.req.raw);
  const cv = user ? await cvFor(user.userId) : null;
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' };
  if (!cv) return c.body(null, 404, headers);
  const pdf = await cvPdf(cv, new Date());
  const place = c.req.query('download') === '1' ? 'attachment' : 'inline';
  return c.body(new Uint8Array(pdf), 200, { ...headers, 'Content-Type': 'application/pdf', 'Content-Length': String(pdf.byteLength), 'Content-Disposition': `${place}; filename="${cvFileName(cv.name)}"` });
});

// The member's letter on the same paper as their CV. It is drawn and handed back; nothing is stored (WP-0704).
app.post('/api/my-letter', async (c) => {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin' };
  // A letter is at most 4,000 characters, which a form can triple. Anything larger is not read.
  if (Number(c.req.header('content-length') ?? Infinity) > 60_000) return c.body(null, 413, headers);
  const { user } = await createContext(c.req.raw);
  // The browser shows whatever comes back, so a person whose sign-in has ended gets a page, not a blank one.
  if (!user) return c.redirect('/auth', 303);
  const cv = await cvFor(user.userId);
  if (!cv) return c.redirect('/profile/create', 303);
  const { text } = await c.req.parseBody().catch(() => ({ text: null }));
  if (typeof text !== 'string' || !text.trim() || text.replace(/\r\n/g, '\n').length > 4000) return c.body(null, 400, headers);
  const pdf = await letterPdf(text, cv, new Date());
  return c.body(new Uint8Array(pdf), 200, { ...headers, 'Content-Type': 'application/pdf', 'Content-Length': String(pdf.byteLength), 'Content-Disposition': `attachment; filename="${letterFileName(cv.name)}"` });
});

// Settles payments whose notification was missed. Scheduled once payments are live.
app.get('/api/internal/payments-reconcile', async (c) => {
  const refused = cronRefusal(c.req.header('authorization'));
  if (refused) return c.json({ error: refused.error }, refused.status);
  if (!paymentProvider()) return c.json({ error: 'payments_off' }, 503);
  return c.json(await reconcile());
});

// Sweep of the evidence outbox.
app.get('/api/internal/drain-events', async (c) => {
  const refused = cronRefusal(c.req.header('authorization'));
  if (refused) return c.json({ error: refused.error }, refused.status);
  const result = await processEvents(500);
  const endedAttempts = await clearEndedAttempts().catch(() => null);
  console.log(JSON.stringify({ msg: 'evidence.drain.cron', ...result, endedAttempts }));
  return c.json(result);
});

// PDR-0029: re-check the original adverts behind open curated listings.
app.get('/api/internal/check-listings', async (c) => {
  const refused = cronRefusal(c.req.header('authorization'));
  if (refused) return c.json({ error: refused.error }, refused.status);
  const result = await checkListings();
  console.log(JSON.stringify({ msg: 'listings.freshness.cron', ...result }));
  return c.json(result);
});

// PDR-0030: one morning-scout slot (several daily slots in vercel.json; each reads or discovers).
app.get('/api/internal/morning-scout', async (c) => {
  const refused = cronRefusal(c.req.header('authorization'));
  if (refused) return c.json({ error: refused.error }, refused.status);
  const result = await runMorningSlot();
  // PDR-0065: then the rest of the slot writes out adverts that still have only a summary.
  const details = await fillDetails({ actor: null, budgetMs: 200_000 });
  console.log(JSON.stringify({ msg: 'scout.morning.cron', ...result, details }));
  return c.json(result);
});

// PDR-0059: the morning's job alert emails.
app.get('/api/internal/job-alerts', async (c) => {
  const refused = cronRefusal(c.req.header('authorization'));
  if (refused) return c.json({ error: refused.error }, refused.status);
  const result = await runJobAlerts();
  console.log(JSON.stringify({ msg: 'job_alerts.cron', ...result }));
  return c.json(result);
});

// The unsubscribe button mail apps show themselves (RFC 8058) posts here. Opening the address in a
// browser only leads to the page with the Stop button, so a mail scanner cannot stop an alert.
app.post('/api/job-alerts/stop/:token', async (c) => {
  const token = c.req.param('token');
  if (/^[A-Za-z0-9_-]{43}$/.test(token)) await stopByKey(token);
  return c.body(null, 200, { 'Cache-Control': 'no-store' });
});
app.get('/api/job-alerts/stop/:token', (c) => {
  const token = c.req.param('token');
  return c.redirect(`/job-alerts/manage${/^[A-Za-z0-9_-]{43}$/.test(token) ? `#stop.${token}` : ''}`, 302);
});

// PDR-0060: the pages and open jobs search engines should know about. Closed jobs drop out by themselves.
app.get('/sitemap.xml', async (c) => {
  const open = await db.select({ id: jobs.id, changed: jobs.updatedAt }).from(jobs).where(publiclyVisible(new Date())).orderBy(desc(jobs.publishedAt)).limit(5000);
  const urls = [
    ...Object.keys(PUBLIC_PAGES).map((path) => `<url><loc>${SITE}${path}</loc></url>`),
    ...open.map((job) => `<url><loc>${SITE}/jobs/${job.id}</loc><lastmod>${job.changed.toISOString()}</lastmod></url>`),
  ];
  return c.body(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=0, s-maxage=3600' });
});

// PDR-0060: WhatsApp and the like read a shared link without running the page, so they get the job's own words.
// vercel.json sends only them here; everyone else gets the page itself.
app.get('/jobs/:id', async (c, next) => {
  if (!wantsPreview(c.req.header('user-agent'))) return next();
  const html = await jobPreview(c.req.param('id'));
  return html ? c.html(html, 200, { 'Cache-Control': 'no-store' }) : c.body(null, 404);
});

// SPA fallback — serve dist/index.html for non-API routes when this app is
// run as the standalone Node server (server/boot.ts). Not exercised when
// deployed on Vercel, since vercel.json only routes /api/* to this app —
// Vercel's own static hosting serves the frontend directly in that case.
app.get('*', async (c) => {
  try {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const url = new URL(c.req.url);
    const distPath = path.resolve('dist');

    // Try to serve the requested file from dist
    const filePath = path.join(distPath, url.pathname === '/' ? 'index.html' : url.pathname);
    const stat = await fs.stat(filePath).catch(() => null);

    if (stat?.isFile()) {
      const ext = path.extname(filePath);
      const contentTypes: Record<string, string> = {
        '.html': 'text/html',
        '.js': 'application/javascript',
        '.css': 'text/css',
        '.json': 'application/json',
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.svg': 'image/svg+xml',
        '.ico': 'image/x-icon',
      };
      const content = await fs.readFile(filePath);
      return c.newResponse(content, 200, {
        'Content-Type': contentTypes[ext] || 'application/octet-stream',
      });
    }

    // Fallback to index.html for SPA routing
    const indexHtml = await fs.readFile(path.join(distPath, 'index.html'), 'utf-8');
    return c.html(indexHtml);
  } catch {
    return c.text('Not Found', 404);
  }
});
