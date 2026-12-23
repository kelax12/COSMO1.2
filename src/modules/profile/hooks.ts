// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Hooks React Query
// ═══════════════════════════════════════════════════════════════════

import { useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getProfileRepository } from '@/lib/repository.factory';
import { categoryKeys } from '@/modules/categories/constants';
import { friendKeys } from '@/modules/friends/constants';
import { habitKeys } from '@/modules/habits/constants';
import { okrsKeys } from '@/modules/okrs/constants';
import { taskKeys } from '@/modules/tasks/constants';
import { profileKeys } from './constants';
import type {
  ProfileLookup,
  ProfilePreferences,
  ProfileReportReason,
  SetItemVisibilityInput,
  UpdateMyProfileInput,
} from './types';

/** Un profil par pseudo ou par id ; `null` = 404 pour tous. */
export const useProfile = (lookup: ProfileLookup | null) =>
  useQuery({
    queryKey: lookup ? profileKeys.detail(lookup) : [...profileKeys.all, 'none'],
    queryFn: () => getProfileRepository().getProfile(lookup as ProfileLookup),
    enabled: lookup !== null,
    retry: false,
  });

/** Lecture au clic, pour l'export de portabilité : jamais un cache périmé. */
export const useLoadMyProfile = () =>
  useCallback((userId: string) => getProfileRepository().getProfile({ userId }), []);

export const useUsernameSuggestion = (options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: profileKeys.suggestion(),
    queryFn: () => getProfileRepository().suggestUsername(),
    enabled: options?.enabled ?? true,
  });

export const useUpdateMyProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateMyProfileInput) => getProfileRepository().updateMyProfile(input),
    // Le pseudo sert de clé de cache : tout le module repart.
    onSuccess: () => qc.invalidateQueries({ queryKey: profileKeys.all }),
  });
};

export const useSetProfilePreferences = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<ProfilePreferences>) => getProfileRepository().setPreferences(patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: profileKeys.all }),
  });
};

const ITEM_KEYS = {
  habit: habitKeys.all,
  okr: okrsKeys.all,
  task: taskKeys.all,
  category: categoryKeys.all,
} as const;

/** « Repasser en Privé retire l'élément partout, tout de suite » : profil ET module de l'élément repartent. */
export const useSetItemVisibility = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SetItemVisibilityInput) => getProfileRepository().setItemVisibility(input),
    onSuccess: (_void, input) => {
      void qc.invalidateQueries({ queryKey: profileKeys.all });
      void qc.invalidateQueries({ queryKey: ITEM_KEYS[input.kind] });
    },
  });
};

export const useSendFriendRequestByUsername = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (username: string) => getProfileRepository().sendFriendRequestByUsername(username),
    onSuccess: () => qc.invalidateQueries({ queryKey: friendKeys.sentRequests() }),
  });
};

export const useReportProfile = () =>
  useMutation({
    mutationFn: ({ username, reason }: { username: string; reason: ProfileReportReason }) =>
      getProfileRepository().reportProfile(username, reason),
  });
