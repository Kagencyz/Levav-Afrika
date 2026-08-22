import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn(), update: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { talentRouter } from './talent.js';

function selectRows(rows: unknown[]) {
  return {
    from: () => ({
      where: () => ({ limit: vi.fn().mockResolvedValue(rows) }),
    }),
  };
}

describe('own-profile write ownership', () => {
  it('does not let an administrator use the own-profile procedure to update another member', async () => {
    const ownerUserId = '2e8d7a31-afb7-4aa6-8984-7312dac14368';
    const adminUserId = 'd3818fc0-8a40-488b-a2e3-c3cfbb6836ad';
    const profileId = 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040';
    mocks.select.mockReturnValueOnce(selectRows([{ id: profileId, userId: ownerUserId, skills: [] }]));
    const returning = vi.fn().mockResolvedValue([{ id: profileId, userId: ownerUserId, headline: 'Changed by an administrator' }]);
    const where = vi.fn(() => ({ returning }));
    const set = vi.fn(() => ({ where }));
    mocks.update.mockReturnValueOnce({ set });

    await expect(talentRouter.createCaller({
      user: { userId: adminUserId, email: 'admin@example.com', accessLevel: 'admin' },
      session: {},
    }).update({ id: profileId, headline: 'Changed by an administrator' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(mocks.update).not.toHaveBeenCalled();
  });
});
