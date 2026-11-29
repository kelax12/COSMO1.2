import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getWeeklyShareRepository } from '@/lib/repository.factory';
import { weeklyShareKeys } from './constants';
import type { PublishWeeklyShareInput } from './types';

export const useMyWeeklyShare = (options?: { enabled?: boolean }) =>
  useQuery({
    queryKey: weeklyShareKeys.mine(),
    queryFn: () => getWeeklyShareRepository().getMine(),
    enabled: options?.enabled ?? true,
  });

export const usePublishWeeklyShare = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PublishWeeklyShareInput) => getWeeklyShareRepository().publish(input),
    onSuccess: (settings) => {
      qc.setQueryData(weeklyShareKeys.mine(), settings);
    },
  });
};

export const useRevokeWeeklyShare = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => getWeeklyShareRepository().revoke(),
    onSuccess: () => qc.invalidateQueries({ queryKey: weeklyShareKeys.all }),
  });
};

export const usePublicWeeklyShare = (token: string | undefined) =>
  useQuery({
    queryKey: weeklyShareKeys.public(token ?? ''),
    queryFn: () => getWeeklyShareRepository().getPublic(token ?? ''),
    enabled: !!token,
    retry: false,
  });
