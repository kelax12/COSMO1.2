import { useMemo } from 'react';
import type { TeamOKR } from '@/modules/team-okrs';
import { okrRows } from './apercu-team.helpers';
import { okrBreakdown, overallOkrProgress } from './team-stats.helpers';
import { useOkrExecution } from './use-okr-execution';

/** Statistiques : la moyenne et le détail par objectif, sur la même lecture. */
export function useOkrFigures(orgId: string, okrs: TeamOKR[]) {
  const exec = useOkrExecution(orgId);
  return useMemo(
    () => ({ okrProgress: overallOkrProgress(okrs, exec), okrStats: okrBreakdown(okrs, exec) }),
    [okrs, exec],
  );
}

/** Aperçu : les lignes du widget OKR. */
export function useCompanyOkrRows(orgId: string, okrs: TeamOKR[]) {
  const exec = useOkrExecution(orgId);
  return useMemo(() => okrRows(okrs, false, exec), [okrs, exec]);
}
