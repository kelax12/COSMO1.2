// TEAM-PROJECTS : hook de l'historique de santé d'un projet (mig. 274).
import { useQuery } from '@tanstack/react-query';
import { getTeamProjectsRepository } from '@/lib/repository.factory';
import { teamProjectKeys } from './constants';

/** `data === null` : historique indisponible (migration non appliquée), à masquer. */
export const useProjectHealthPoints = (projectId: string) => {
  const repository = getTeamProjectsRepository();
  return useQuery({
    queryKey: teamProjectKeys.healthPoints(projectId),
    queryFn: () => repository.getProjectHealthPoints(projectId),
    // Historique indisponible : ne pas redemander de la session.
    staleTime: (query) => (query.state.data === null ? Infinity : 1000 * 30),
  });
};
