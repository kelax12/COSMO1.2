import { useMemo } from 'react';
import { startOfDay, subDays } from 'date-fns';
import { useTeamTaskPages, type TeamProject } from '@/modules/team-projects';
import { overdueByAssignee } from './member-directory.overdue';

/**
 * Retards par personne, pour l'admin seul (un autre ne lit qu'une partie des
 * tâches). Même lecture et même règle que la liste ouverte au clic : le chiffre
 * est celui qu'on y trouvera. Liste incomplète (page suivante) : aucun chiffre.
 */
export function useOverdueByMember(orgId: string | undefined, projects: TeamProject[] | undefined): Map<string, number> | null {
  const recentSince = useMemo(() => startOfDay(subDays(new Date(), 30)).toISOString(), []);
  const { data, hasNextPage } = useTeamTaskPages(orgId, recentSince);
  return useMemo(
    () => (data && projects && !hasNextPage ? overdueByAssignee(data.pages.flat(), projects) : null),
    [data, projects, hasNextPage],
  );
}
