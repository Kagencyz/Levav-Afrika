import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn(), update: vi.fn(), insert: vi.fn(), delete: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { talentRouter } from './talent.js';

const owner = {
  userId: '2e8d7a31-afb7-4aa6-8984-7312dac14368',
  email: 'owner@example.com',
  accessLevel: 'standard' as const,
};
const stranger = {
  ...owner,
  userId: 'd3818fc0-8a40-488b-a2e3-c3cfbb6836ad',
  email: 'stranger@example.com',
};

function selectRows(rows: unknown[]) {
  return {
    from: () => ({
      where: () => ({
        limit: vi.fn().mockResolvedValue(rows),
        orderBy: vi.fn().mockResolvedValue(rows),
      }),
    }),
  };
}

const profile = {
  id: 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040',
  userId: owner.userId,
  name: 'Member',
  bio: null,
  category: null,
  headline: 'Accountant',
  about: null,
  photoKey: null,
  coverImageKey: null,
  careerRoleId: null,
  selfDescribedTitle: 'Bursar',
  skills: [],
  location: null,
  createdAt: new Date(),
  profileVisibility: 'public' as const,
  basicsVisibility: 'public' as const,
  experienceVisibility: 'private' as const,
  educationVisibility: 'private' as const,
  projectsVisibility: 'private' as const,
  certificationsVisibility: 'private' as const,
  linksVisibility: 'private' as const,
};

describe('talent profile privacy', () => {
  beforeEach(() => vi.clearAllMocks());

  it('returns no private sections to another member through the direct API', async () => {
    mocks.select.mockReturnValueOnce(selectRows([profile]));

    const result = await talentRouter.createCaller({ user: stranger, session: {} })
      .getById({ id: profile.id });

    expect(result).toMatchObject({ id: profile.id, experience: [], projects: [] });
    expect(mocks.select).toHaveBeenCalledOnce();
  });

  it('rejects a cross-user update before executing a write', async () => {
    mocks.select.mockReturnValueOnce(selectRows([profile]));

    await expect(talentRouter.createCaller({ user: stranger, session: {} }).update({
      id: profile.id,
      headline: 'Changed by someone else',
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('preserves legacy clear semantics when an older client submits a null category', async () => {
    mocks.select.mockReturnValueOnce(selectRows([profile]));
    const returning = vi.fn().mockResolvedValue([{ ...profile, selfDescribedTitle: null }]);
    const where = vi.fn(() => ({ returning }));
    const set = vi.fn(() => ({ where }));
    mocks.update.mockReturnValueOnce({ set });

    await talentRouter.createCaller({ user: owner, session: {} }).update({
      id: profile.id,
      category: null,
    });

    expect(set).toHaveBeenCalledWith(expect.objectContaining({
      selfDescribedTitle: null,
    }));
  });

  it('stores a profile item against the authenticated owner and their profile', async () => {
    mocks.select.mockReturnValueOnce(selectRows([{ id: profile.id }]));
    const returning = vi.fn().mockResolvedValue([{ id: crypto.randomUUID(), title: 'Bursar' }]);
    const values = vi.fn(() => ({ returning }));
    mocks.insert.mockReturnValueOnce({ values });

    await talentRouter.createCaller({ user: owner, session: {} }).addItem({
      kind: 'experience',
      title: 'Bursar',
      organisation: 'Mission school',
      visibility: 'private',
      featured: false,
      displayOrder: 0,
    });

    expect(values).toHaveBeenCalledWith(expect.objectContaining({
      talentId: profile.id,
      ownerUserId: owner.userId,
      title: 'Bursar',
      visibility: 'private',
    }));
  });

  it('rejects profile text that exceeds database and mobile-safe bounds before writing', async () => {
    await expect(talentRouter.createCaller({ user: owner, session: {} }).create({
      name: 'x'.repeat(256),
      bio: 'About',
      skills: [],
      location: 'Lusaka',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(mocks.insert).not.toHaveBeenCalled();
  });
});
