import { describe, expect, it } from 'vitest';
import { canViewProfileSection, publicProfileIdentity } from './profileVisibility.js';

const profile = {
  id: 'profile-1',
  userId: 'owner-1',
  name: 'Amina Banda',
  bio: 'Legacy biography',
  category: 'Bursar',
  headline: 'Finance professional',
  about: 'Self-declared profile text',
  photoKey: null,
  coverImageKey: null,
  careerRoleId: null,
  selfDescribedTitle: 'Bursar',
  skills: ['Bookkeeping'],
  location: 'Lusaka',
  createdAt: new Date('2026-08-22T00:00:00Z'),
  basicsVisibility: 'private' as const,
};

describe('server profile visibility', () => {
  it('does not expose a private section to a direct cross-user read', () => {
    expect(canViewProfileSection('private', 'viewer-2', profile.userId)).toBe(false);
    expect(publicProfileIdentity(profile, 'viewer-2')).toBeNull();
  });

  it('does not treat signed-in visibility as public visibility', () => {
    expect(canViewProfileSection('signed_in', null, profile.userId)).toBe(false);
    expect(canViewProfileSection('signed_in', 'viewer-2', profile.userId)).toBe(true);
  });

  it('always allows the owner to preview their own section', () => {
    expect(canViewProfileSection('private', profile.userId, profile.userId)).toBe(true);
  });
});
