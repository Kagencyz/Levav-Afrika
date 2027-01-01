/** POST /api/my-letter through the real Vercel entry, with the body already parsed as Vercel parses it. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

const cv = { name: 'Mary Phiri', headline: null, location: null, phone: null, email: 'm@example.com', summary: null, skills: [], languages: [], experience: [], education: [], checked: false };
const cvFor = vi.fn(async (id: string) => (id === 'u1' ? cv : null));
vi.mock('./lib/cv/cvData.js', async (original) => ({ ...(await original<object>()), cvFor }));
vi.mock('./context.js', () => ({
  createContext: vi.fn(async (req: Request) => {
    const who = req.headers.get('cookie')?.match(/who=(\w+)/)?.[1];
    return { user: who ? { userId: who, accessLevel: 'standard' } : null, session: {} };
  }),
}));

let server: Server;
let base = '';
beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://unused@localhost/unused', SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'test', CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  });
  const { default: handler } = await import('../api/index.js');
  server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const raw = Buffer.concat(chunks).toString();
    const type = req.headers['content-type'] ?? '';
    const body = type.startsWith('application/x-www-form-urlencoded') ? Object.fromEntries(new URLSearchParams(raw)) : Buffer.from(raw);
    await handler(Object.assign(req, { body }) as never, res as never);
  });
  await new Promise<void>((done) => { server.listen(0, '127.0.0.1', done); });
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => { server.close(); });

const post = (text: string, who?: string) => fetch(`${base}/api/my-letter`, { method: 'POST', redirect: 'manual', headers: who ? { cookie: `who=${who}` } : {}, body: new URLSearchParams({ text }) });

describe('the letter download', () => {
  it('returns the letter as a PDF on Vercel', async () => {
    const response = await post('Dear team,\r\n\r\nI count stock & cash.', 'u1');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toBe('attachment; filename="Mary-Phiri-Cover-letter.pdf"');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Buffer.from(await response.arrayBuffer()).subarray(0, 5).toString()).toBe('%PDF-');
  });
  it('sends people without a sign-in or a profile to the page that fixes it', async () => {
    const out = await post('Dear team,');
    expect([out.status, out.headers.get('location')]).toEqual([303, '/auth']);
    const none = await post('Dear team,', 'u2');
    expect([none.status, none.headers.get('location')]).toEqual([303, '/profile/create']);
  });
  it('refuses nothing to write and too much', async () => {
    expect((await post('   ', 'u1')).status).toBe(400);
    expect((await post('a'.repeat(4001), 'u1')).status).toBe(400);
    expect((await post('a'.repeat(70_000), 'u1')).status).toBe(413);
  });
  it('refuses a broken upload without failing', async () => {
    const response = await fetch(`${base}/api/my-letter`, { method: 'POST', headers: { cookie: 'who=u1', 'content-type': 'multipart/form-data; boundary=x' }, body: 'nonsense' });
    expect(response.status).toBe(400);
  });
});
