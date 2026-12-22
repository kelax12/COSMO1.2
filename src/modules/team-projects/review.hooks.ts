// TEAM-PROJECTS : décision du validateur désigné (mig. 282).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getTeamProjectsRepository } from '@/lib/repository.factory';
import { teamProjectKeys } from './constants';

/**
 * La base sait-elle laisser le validateur décider ? `false` pendant la lecture,
 * en cas d'erreur, et tant que la migration manque : pas de bouton qui échoue.
 */
export const useCanDecideAsValidator = (enabled: boolean): boolean => {
  const repository = getTeamProjectsRepository();
  const { data } = useQuery({
    queryKey: teamProjectKeys.validatorRight,
    queryFn: () => repository.canDecideAsValidator(),
    enabled,
    staleTime: 1000 * 60 * 60,
  });
  return enabled && data === true;
};

/** Valider ou renvoyer. L'appelant dit le résultat, échec compris. */
export const useDecideTeamTaskReview = (orgId: string) => {
  const queryClient = useQueryClient();
  const repository = getTeamProjectsRepository();
  return useMutation({
    mutationFn: ({ taskId, accept }: { taskId: string; accept: boolean }) => repository.decideTaskReview(taskId, accept),
    // Même sur un refus : la tâche a pu être décidée ailleurs.
    onSettled: () => queryClient.invalidateQueries({ queryKey: teamProjectKeys.tasks(orgId) }),
  });
};
