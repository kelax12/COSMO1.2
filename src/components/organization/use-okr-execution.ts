import { useMemo } from 'react';
import { useKRProjects, useTeamOKRs } from '@/modules/team-okrs';
import { useTeamProjectTaskStats } from '@/modules/team-projects';
import type { OkrExec } from './okr-execution.helpers';

/** Liens KR ↔ projets et comptes serveur : tout écran qui chiffre un OKR les lit ici. */
export function useOkrExecution(orgId: string | undefined): OkrExec {
  const { data: links } = useKRProjects(orgId);
  const { data: stats } = useTeamProjectTaskStats(orgId);
  return useMemo(
    () => ({ links: links ?? [], statsById: new Map((stats ?? []).map((r) => [r.projectId, r])) }),
    [links, stats],
  );
}

/** Les OKR de l'organisation et de quoi les chiffrer. */
export function useOkrsWithExecution(orgId: string) {
  const { data: okrs = [] } = useTeamOKRs(orgId);
  return { okrs, okrExec: useOkrExecution(orgId) };
}
