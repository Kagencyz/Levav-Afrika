/** GET /api/talent-photo/:id — one 404 for every refusal, safe headers, cache only on the current version. */
import { beforeAll, describe, expect, it, vi } from 'vitest';

const photoForViewer = vi.fn();
vi.mock('./lib/talentPhotoServe.js', () => ({ photoForViewer }));
vi.mock('./context.js', () => ({
  createContext: vi.fn(async (req: Request) => ({
    user: req.headers.get('cookie')?.includes('signed-in') ? { userId: 'u1', accessLevel: 'standard' } : null,
    session: {},
  })),
}));

let app: typeof import('./app.js').app;
const SHA = 'ab'.repeat(32);
const image = Buffer.from('RIFF....WEBP');

beforeAll(async () => {
  Object.assign(process.env, {
    DATABASE_URL: process.env.DATABASE_URL ?? 'postgres://unused@localhost/unused',
    SUPABASE_URL: process.env.SUPABASE_URL ?? 'https://example.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY ?? 'test',
    CORS_ORIGIN: process.env.CORS_ORIGIN ?? 'http://localhost:5173',
  });
  ({ app } = await import('./app.js'));
});

const get = (path: string, headers: Record<string, string> = {}) => app.fetch(new Request(`http://localhost${path}`, { headers }));

describe('talent photo address', () => {
  it('answers 404 with no-store when the viewer may not see it', async () => {
    photoForViewer.mockResolvedValueOnce(null);
    const response = await get('/api/talent-photo/abc');
    expect(response.status).toBe(404);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(photoForViewer).toHaveBeenLastCalledWith('abc', null);
  });

  it('serves WebP with nosniff and a sandbox CSP, cached for a year only on the current version', async () => {
    photoForViewer.mockResolvedValue({ image, sha256: SHA });
    const current = await get(`/api/talent-photo/t1?v=${SHA.slice(0, 16)}`, { cookie: 'signed-in' });
    expect(current.status).toBe(200);
    expect(current.headers.get('content-type')).toBe('image/webp');
    expect(current.headers.get('x-content-type-options')).toBe('nosniff');
    expect(current.headers.get('content-security-policy')).toContain('sandbox');
    expect(current.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
    expect(photoForViewer).toHaveBeenLastCalledWith('t1', { userId: 'u1', accessLevel: 'standard' });
    const stale = await get('/api/talent-photo/t1?v=0000000000000000', { cookie: 'signed-in' });
    expect(stale.headers.get('cache-control')).toBe('private, no-cache');
    const unchanged = await get('/api/talent-photo/t1', { cookie: 'signed-in', 'if-none-match': current.headers.get('etag')! });
    expect(unchanged.status).toBe(304);
  });
});
