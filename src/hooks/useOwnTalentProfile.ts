import { trpc } from '@/providers/trpc';

/**
 * The signed-in member's own talent profile (WP-0701). Read-only here:
 * the profile editor at /profile/create writes through talent.saveOwnProfile.
 */
export function useOwnTalentProfile(enabled = true) {
  const query = trpc.talent.getOwnProfile.useQuery(undefined, { enabled, retry: false });
  return { profile: query.data, isLoading: query.isLoading };
}
