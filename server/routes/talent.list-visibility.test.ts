import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { talentRouter } from './talent.js';

const signedInMember = {
  userId: '2e8d7a31-afb7-4aa6-8984-7312dac14368',
  email: 'member@example.com',
  accessLevel: 'standard' as const,
};

const signedInProfile = {
  id: 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040',
  userId: 'd3818fc0-8a40-488b-a2e3-c3cfbb6836ad',
  name: 'Member-visible professional',
  bio: null,
  headline: 'Bursar',
  about: null,
  photoKey: null,
  coverImageKey: null,
  careerRoleId: null,
  selfDescribedTitle: 'Bursar',
  basicsClaimState: 'self_declared' as const,
  skills: ['Budgeting'],
  location: 'Lusaka',
  createdAt: new Date('2026-08-22T00:00:00.000Z'),
  profileVisibility: 'signed_in' as const,
  basicsVisibility: 'signed_in' as const,
};

function mockDirectoryQueries(rows: unknown[]) {
  mocks.select
    .mockReturnValueOnce({
      from: () => ({
        where: () => ({
          limit: () => ({
            offset: () => ({
              orderBy: vi.fn().mockResolvedValue(rows),
            }),
          }),
        }),
      }),
    })
    .mockReturnValueOnce({
      from: () => ({
        where: vi.fn().mockResolvedValue([{ value: rows.length }]),
      }),
    });
}

describe('talent directory visibility', () => {
  beforeEach(() => vi.clearAllMocks());

  it('includes signed-in-only profiles for an authenticated member', async () => {
    mockDirectoryQueries([signedInProfile]);

    const result = await talentRouter.createCaller({ user: signedInMember, session: {} })
      .list({ page: 1, limit: 12 });

    expect(result.talents).toEqual([
      expect.objectContaining({ id: signedInProfile.id, name: signedInProfile.name }),
    ]);
  });

  it('does not expose signed-in-only profiles to an anonymous visitor', async () => {
    mockDirectoryQueries([signedInProfile]);

    const result = await talentRouter.createCaller({ user: null, session: {} })
      .list({ page: 1, limit: 12 });

    expect(result.talents).toEqual([]);
  });
});
