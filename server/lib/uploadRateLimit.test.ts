import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { consumeProfileUpload, MAX_PROFILE_UPLOADS_PER_HOUR } from './uploadRateLimit.js';

describe('profile upload rate limit', () => {
  beforeEach(() => vi.clearAllMocks());

  it('uses a shared atomic database counter', async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [{ allowed: true }] });
    await expect(consumeProfileUpload(crypto.randomUUID())).resolves.toBeUndefined();
    expect(mocks.execute).toHaveBeenCalledOnce();
    expect(MAX_PROFILE_UPLOADS_PER_HOUR).toBe(12);
  });

  it('rejects when the atomic statement returns no slot', async () => {
    mocks.execute.mockResolvedValueOnce({ rows: [] });
    await expect(consumeProfileUpload(crypto.randomUUID()))
      .rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
  });
});
