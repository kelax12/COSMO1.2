// ORG-ABSENCES : hooks React Query.
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { teamProjectKeys } from '@/modules/team-projects/constants';
import { getTeamProjectsRepository } from '@/lib/repository.factory';
import { todayKeyInTz } from '@/lib/timezone';
import { ApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import { translator } from '@/i18n/useT';
import { orgAbsenceKeys } from './constants';
import { useOrgAbsences } from './queries';
import { getOrgAbsencesRepository } from './repository.instance';
import type { OrgAbsence, SaveAbsenceInput } from './types';

const NONE: OrgAbsence[] = [];

/** Demandes de relais en attente, pour un administrateur : la plus proche d'abord. */
export function useAbsenceCoverRequests(orgId: string | undefined): OrgAbsence[] {
  const { data = NONE } = useOrgAbsences(orgId);
  return useMemo(() => {
    const today = todayKeyInTz();
    return data.filter((a) => a.coverRequestedAt && a.endDay >= today);
  }, [data]);
}

/** Tâches ouvertes par personne, telles que l'appelant peut les lire. */
export const useOpenTaskCounts = (orgId: string) =>
  useQuery({
    queryKey: [...teamProjectKeys.tasks(orgId), 'open-counts'],
    queryFn: async () => {
      const rows = await getTeamProjectsRepository().getMemberWorkload(orgId, todayKeyInTz());
      return new Map(rows.map((r) => [r.userId, r.openTasks]));
    },
    staleTime: 1000 * 30,
  });

/**
 * L'absence ouverte n'est plus celle de la base : revalider échouerait toujours.
 * L'écran se ferme, et se rouvre sur les dates relues.
 */
export const isAbsenceOutdated = (error: unknown): boolean =>
  error instanceof ApiError && (error.code === 'absence_changed' || error.code === 'not_found');

export const useSaveAbsence = (orgId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveAbsenceInput) => getOrgAbsencesRepository().saveAbsence(orgId, input),
    onError: (error: Error) => toast.error(translator('orgAdmin').t('lot9Absences.saveFailed', { message: error.message })),
    // Un refus « déjà changé » relit aussi tâches et projets : la fenêtre se met à jour.
    onSettled: (_id, _error, input) => {
      if (input.changes.length > 0) queryClient.invalidateQueries({ queryKey: teamProjectKeys.projects(orgId) });
      queryClient.invalidateQueries({ queryKey: orgAbsenceKeys.all });
      queryClient.invalidateQueries({ queryKey: teamProjectKeys.tasks(orgId) });
    },
  });
};

export const useDeleteAbsence = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (absenceId: string) => getOrgAbsencesRepository().deleteAbsence(absenceId),
    onSuccess: () => toast.success(translator('orgAdmin').t('lot9Absences.deleted')),
    onError: (error: Error) => toast.error(translator('orgAdmin').t('lot9Absences.deleteFailed', { message: error.message })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: orgAbsenceKeys.all }),
  });
};
