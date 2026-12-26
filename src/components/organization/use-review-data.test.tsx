// @vitest-environment jsdom
// Une lecture en échec ne passe jamais pour une organisation vide.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';

const reads = vi.hoisted(() => {
  const names = ['tasks', 'projects', 'projectTeams', 'activity', 'teams', 'memberships', 'okrs', 'krProjects', 'stats', 'absences'] as const;
  type Name = (typeof names)[number];
  const failed = new Set<string>();
  const refetch = Object.fromEntries(names.map((n) => [n, vi.fn()])) as unknown as Record<Name, ReturnType<typeof vi.fn>>;
  const query = (n: Name) => () => ({
    data: failed.has(n) ? undefined : [], isLoading: false,
    isError: failed.has(n), isLoadingError: failed.has(n), refetch: refetch[n],
  });
  return { names, failed, refetch, query };
});

vi.mock('@/modules/team-projects', async (o) => ({
  ...(await o<typeof import('@/modules/team-projects')>()),
  useTeamTaskWorkingSet: reads.query('tasks'), useTeamProjects: reads.query('projects'),
  useTeamProjectTeams: reads.query('projectTeams'), useOrgActivity: reads.query('activity'),
  useTeamProjectTaskStats: reads.query('stats'),
}));
vi.mock('@/modules/org-teams', async (o) => ({
  ...(await o<typeof import('@/modules/org-teams')>()),
  useOrgTeams: reads.query('teams'), useOrgTeamMembers: reads.query('memberships'),
}));
vi.mock('@/modules/team-okrs', async (o) => ({
  ...(await o<typeof import('@/modules/team-okrs')>()),
  useTeamOKRs: reads.query('okrs'), useKRProjects: reads.query('krProjects'),
}));
vi.mock('@/modules/org-absences', async (o) => ({
  ...(await o<typeof import('@/modules/org-absences')>()),
  useOrgAbsences: reads.query('absences'),
}));

import { useReviewData } from './use-review-data';

const read = () => renderHook(() => useReviewData('o1', [], 'base')).result.current;
beforeEach(() => { reads.failed.clear(); vi.clearAllMocks(); });

describe('useReviewData', () => {
  it('tout est lu : aucune erreur', () => expect(read().isError).toBe(false));

  it.each(reads.names)('%s en échec : erreur, et « Réessayer » relance cette lecture', (name) => {
    reads.failed.add(name);
    const data = read();
    expect(data.isError).toBe(true);
    data.refetch();
    expect(reads.refetch[name]).toHaveBeenCalled();
  });
});
