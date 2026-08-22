import { trpc } from '@/providers/trpc';

export interface TalentProfileInput {
  name: string;
  bio: string;
  /** @deprecated Legacy compatibility only; new profile edits use taxonomy fields. */
  category?: string | null;
  skills: string[];
  location: string;
  headline?: string;
  about?: string;
  careerRoleId?: string | null;
  selfDescribedTitle?: string | null;
  profileVisibility?: 'public' | 'signed_in' | 'private';
  basicsVisibility?: 'public' | 'signed_in' | 'private';
}

/**
 * Single source of truth for "does the current user have a real talent
 * profile, and how do I create/update it" — shared by Onboarding.tsx and
 * ProfileCreate.tsx so both pages write to the same backend record instead
 * of each hand-rolling a localStorage-only profile object.
 */
export function useOwnTalentProfile() {
  const utils = trpc.useUtils();
  const query = trpc.talent.getOwnProfile.useQuery();
  const createMutation = trpc.talent.createOwnProfile.useMutation();
  const updateMutation = trpc.talent.updateOwnProfile.useMutation();

  const save = async (input: TalentProfileInput) => {
    if (!query.isSuccess) throw new Error('Own profile has not loaded');
    const result = query.data !== null
      ? await updateMutation.mutateAsync({ id: query.data.id, ...input })
      : await createMutation.mutateAsync(input);
    await utils.talent.getOwnProfile.invalidate();
    return result;
  };

  return {
    profile: query.data,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    retry: query.refetch,
    save,
    isSaving: createMutation.isPending || updateMutation.isPending,
  };
}
