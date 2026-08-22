import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { talentRouter } from './talent.js';

const user = {
  userId: '2e8d7a31-afb7-4aa6-8984-7312dac14368',
  email: 'owner@example.com',
  accessLevel: 'standard' as const,
};

describe('profile link protocol validation', () => {
  it.each([
    'javascript:alert(document.domain)',
    'data:text/html,<script>alert(document.domain)</script>',
  ])('rejects executable profile link protocol %s', async (url) => {
    await expect(talentRouter.createCaller({ user, session: {} }).addItem({
      kind: 'link',
      label: 'Unsafe',
      url,
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect(mocks.select).not.toHaveBeenCalled();
  });
});
