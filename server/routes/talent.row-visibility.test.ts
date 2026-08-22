import { describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ select: vi.fn() }));
vi.mock('../../db/connection.js', () => ({ db: mocks }));

import { talentRouter } from './talent.js';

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

describe('talent profile row visibility', () => {
  it('does not return a private item when its parent section is public', async () => {
    const ownerUserId = '2e8d7a31-afb7-4aa6-8984-7312dac14368';
    const profileId = 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040';
    const profile = {
      id: profileId,
      userId: ownerUserId,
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
      experienceVisibility: 'public' as const,
      educationVisibility: 'private' as const,
      projectsVisibility: 'private' as const,
      certificationsVisibility: 'private' as const,
      linksVisibility: 'private' as const,
    };
    const privateExperience = {
      id: '13a9fd8b-8499-4dbe-814b-993da34cf92f',
      talentId: profileId,
      ownerUserId,
      title: 'Private role',
      organisation: 'Private employer',
      visibility: 'private' as const,
      displayOrder: 0,
      featured: false,
      claimState: 'self_declared' as const,
      description: null,
      startDate: null,
      endDate: null,
      current: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mocks.select
      .mockReturnValueOnce(selectRows([profile]))
      .mockReturnValueOnce(selectRows([privateExperience]));

    const result = await talentRouter.createCaller({ user: null, session: {} })
      .getById({ id: profileId });

    expect(result?.experience).toEqual([]);
  });

  it('does not expose owner or parent identifiers in a public item payload', async () => {
    const ownerUserId = '2e8d7a31-afb7-4aa6-8984-7312dac14368';
    const profileId = 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040';
    const profile = {
      id: profileId,
      userId: ownerUserId,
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
      experienceVisibility: 'public' as const,
      educationVisibility: 'private' as const,
      projectsVisibility: 'private' as const,
      certificationsVisibility: 'private' as const,
      linksVisibility: 'private' as const,
    };
    const publicExperience = {
      id: '13a9fd8b-8499-4dbe-814b-993da34cf92f',
      talentId: profileId,
      ownerUserId,
      title: 'Public role',
      organisation: 'Public employer',
      visibility: 'public' as const,
      displayOrder: 0,
      featured: false,
      claimState: 'self_declared' as const,
      description: null,
      startDate: null,
      endDate: null,
      current: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mocks.select
      .mockReturnValueOnce(selectRows([profile]))
      .mockReturnValueOnce(selectRows([publicExperience]));

    const result = await talentRouter.createCaller({ user: null, session: {} })
      .getById({ id: profileId });

    expect(result?.experience).toHaveLength(1);
    expect(result?.experience[0]).not.toHaveProperty('ownerUserId');
    expect(result?.experience[0]).not.toHaveProperty('talentId');
    expect(result).not.toHaveProperty('category');
  });

  it('places a member-selected featured project before ordinary projects', async () => {
    const ownerUserId = '2e8d7a31-afb7-4aa6-8984-7312dac14368';
    const profileId = 'a0f4cb5e-42ed-43e0-a9f8-6ee641c4a040';
    const profile = {
      id: profileId,
      userId: ownerUserId,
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
      projectsVisibility: 'public' as const,
      certificationsVisibility: 'private' as const,
      linksVisibility: 'private' as const,
    };
    const projects = [
      { title: 'Ordinary', description: null, projectUrl: null, startedAt: null, completedAt: null, visibility: 'public' as const, featured: false, claimState: 'self_declared' as const },
      { title: 'Featured', description: null, projectUrl: null, startedAt: null, completedAt: null, visibility: 'public' as const, featured: true, claimState: 'self_declared' as const },
    ];

    mocks.select
      .mockReturnValueOnce(selectRows([profile]))
      .mockReturnValueOnce(selectRows(projects));

    const result = await talentRouter.createCaller({ user: null, session: {} })
      .getById({ id: profileId });

    expect(result?.projects.map((project) => project.title)).toEqual(['Featured', 'Ordinary']);
  });
});
