// ═══════════════════════════════════════════════════════════════════
// Ce que l'onglet Tâches lit : projets, puis pages de tâches
//
// Une seule réponse à « est-ce chargé, est-ce en échec ? » : une liste vide par
// échec se lisait « aucun projet » ou « aucune tâche ».
// ═══════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { startOfDay, subDays } from 'date-fns';
import { useTeamProjects, useTeamTaskPages, type TeamProject } from '@/modules/team-projects';

const NO_PROJECTS: TeamProject[] = [];

export const useTeamTasksRead = (orgId: string, allStatuses: boolean) => {
  const projects = useTeamProjects(orgId);
  // Lecture ciblée (audit) : hors filtre « Toutes », l'écran n'a
  // besoin que des tâches OUVERTES et de celles terminées récemment (« terminées
  // cette semaine » lit 7 jours, on en prend 30 de marge). Le serveur trie donc
  // AVANT le plafond, et une vieille tâche encore ouverte ne sort plus de la
  // liste parce que l'organisation en a créé mille autres depuis. « Toutes »
  // reste la lecture complète, plafonnée, et le dit par un bandeau.
  const recentSince = useMemo(() => startOfDay(subDays(new Date(), 30)).toISOString(), []);
  // `live` : c'est l'écran où l'on regarde la liste arriver (cf. useTeamTasks).
  // Pages serveur (mig. 191) : au-delà de mille, « Charger plus » lit la page
  // suivante au lieu de laisser les tâches suivantes hors de portée.
  const pages = useTeamTaskPages(orgId, allStatuses ? null : recentSince, { live: true });
  const tasks = useMemo(() => pages.data?.pages.flat() ?? [], [pages.data]);
  const failed: 'projects' | 'tasks' | null = projects.isLoadingError ? 'projects' : pages.isLoadingError ? 'tasks' : null;

  return {
    allProjects: projects.data ?? NO_PROJECTS,
    tasks,
    loading: projects.isLoading || pages.isLoading,
    failed,
    /** Relit ce qui a échoué, et cela seul. */
    retry: () => {
      if (projects.isLoadingError) void projects.refetch();
      if (pages.isLoadingError) void pages.refetch();
    },
    hasNextPage: pages.hasNextPage,
    fetchNextPage: pages.fetchNextPage,
    isFetchingNextPage: pages.isFetchingNextPage,
  };
};
