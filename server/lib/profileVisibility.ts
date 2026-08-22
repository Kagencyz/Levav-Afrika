export type ProfileVisibility = 'public' | 'signed_in' | 'private';

export function canViewProfileSection(
  visibility: ProfileVisibility,
  viewerUserId: string | null,
  ownerUserId: string,
): boolean {
  if (viewerUserId === ownerUserId) return true;
  if (visibility === 'public') return true;
  return visibility === 'signed_in' && viewerUserId !== null;
}

export function publicProfileIdentity(profile: {
  id: string;
  userId: string;
  name: string;
  bio: string | null;
  headline: string | null;
  about: string | null;
  photoKey: string | null;
  coverImageKey: string | null;
  careerRoleId: string | null;
  selfDescribedTitle: string | null;
  basicsClaimState?: 'self_declared';
  skills: string[];
  location: string | null;
  createdAt: Date;
  basicsVisibility: ProfileVisibility;
}, viewerUserId: string | null) {
  if (!canViewProfileSection(profile.basicsVisibility, viewerUserId, profile.userId)) {
    return null;
  }
  return {
    id: profile.id,
    name: profile.name,
    bio: profile.bio,
    headline: profile.headline,
    about: profile.about,
    selfDescribedTitle: profile.selfDescribedTitle,
    claimState: profile.basicsClaimState ?? 'self_declared',
    skills: profile.skills,
    location: profile.location,
    createdAt: profile.createdAt,
  };
}
