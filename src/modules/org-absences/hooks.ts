// ORG-ABSENCES : hooks React Query.
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { teamProjectKeys } from '@/modules/team-projects/constants';
import { getTeamProjectsRepository } from '@/lib/repository.factory';
import { todayKeyInTz } from '@/lib/timezone';
import { toast } from '@/lib/toast';
import { translator } from '@/i18n/useT';
import { orgAbsenceKeys } from './constants';
import { getOrgAbsencesRepository } from './repository.instance';
import type { OrgAbsence, SaveAbsenceInput } from './types';

const NONE: OrgAbsence[] = [];

/** Absences de l'entreprise. Un échec de lecture ne bloque aucun écran : personne n'est dit absent. */
export const useOrgAbsences = (orgId: string | undefined) =>
  useQuery({
    queryKey: orgAbsenceKeys.list(orgId ?? ''),
    queryFn: () => getOrgAbsencesRepository().getAbsences(orgId as string),
    enabled: !!orgId,
    staleTime: 1000 * 60 * 5,
  });

/** Mes absences, pour l'export de mes données. */
export const useMyAbsences = () =>
  useQuery({
    queryKey: orgAbsenceKeys.mine(),
    queryFn: () => getOrgAbsencesRepository().getMyAbsences(),
    staleTime: 1000 * 60 * 5,
  });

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

export const useSaveAbsence = (orgId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveAbsenceInput) => getOrgAbsencesRepository().saveAbsence(orgId, input),
    onSuccess: (_id, input) => {
      if (input.changes.length === 0) return;
      queryClient.invalidateQueries({ queryKey: teamProjectKeys.projects(orgId) });
    },
    onError: (error: Error) => toast.error(translator('orgAdmin').t('lot9Absences.saveFailed', { message: error.message })),
    // Un refus « déjà changé » relit aussi les tâches : la fenêtre se met à jour.
    onSettled: () => {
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
