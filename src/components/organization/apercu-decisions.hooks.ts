// La lecture de « À décider ». Mêmes clés React Query que l'Aperçu : appelée
// ailleurs (navigation), elle ne relit rien de plus sur cet écran.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import { startOfDay, subDays } from 'date-fns';
import { useCanDecideAsValidator, useTeamProjectMembers, useTeamProjects, useTeamTaskDependencies, useTeamTaskSlice, type TeamTask } from '@/modules/team-projects';
import { useMyOrgPermissions, useOrgJoinRequests, useOrgMembers, useOrgNotifications } from '@/modules/organizations';
import { useAbsenceCoverRequests } from '@/modules/org-absences';
import { canDecideReview, listDecisions, type Decision } from './apercu-decisions';
import { dependentIdsOf, unreadMentions } from './my-work.helpers';
import { sortOpenTasks } from './team-projects.helpers';

// Lignes traitées pendant cette visite : elles quittent la liste ET le compte
// tout de suite, et y reviennent si le serveur refuse ou sur « Annuler ».
// En mémoire seulement : une tâche reportée qui en retient encore d'autres
// revient au prochain chargement.
let settled: ReadonlySet<string> = new Set();
const listeners = new Set<() => void>();
const publish = (next: ReadonlySet<string>) => {
  settled = next;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => { listeners.delete(l); };
};
const snapshot = () => settled;

export const settleDecision = (key: string) => publish(new Set(settled).add(key));
export const restoreDecision = (key: string) => publish(new Set([...settled].filter((k) => k !== key)));
export const resetSettledDecisions = () => publish(new Set());

export interface ApercuDecisions {
  items: Decision[];
  /** `items.length` : LE nombre de « À décider ». */
  count: number;
  isLoading: boolean;
}

export function useApercuDecisions(orgId: string, currentUserId: string | undefined): ApercuDecisions {
  const me = currentUserId ?? '';
  const workingSince = useMemo(() => startOfDay(subDays(new Date(), 30)).toISOString(), []);
  const { data: members = [] } = useOrgMembers(orgId || undefined);
  const isAdmin = members.some((m) => m.userId === me && m.role === 'admin');
  const { data: projects = [], isLoading: loadingProjects } = useTeamProjects(orgId);
  const { data: mine = [], isLoading: loadingMine } = useTeamTaskSlice(
    orgId,
    { assigneeId: me, openOrCompletedSince: workingSince },
    { live: true, enabled: !!me && !!orgId },
  );
  const { data: toValidate = [], isLoading: loadingReviews } = useTeamTaskSlice(
    orgId,
    { validatorId: me, status: 'review', limit: 50 },
    { enabled: !!me && !!orgId },
  );
  const { data: deps = [] } = useTeamTaskDependencies(orgId);
  const { data: notifications = [] } = useOrgNotifications(orgId);
  const { data: joinRequests = [] } = useOrgJoinRequests(isAdmin ? orgId : undefined);
  const coverRequests = useAbsenceCoverRequests(isAdmin ? orgId : undefined);
  const { can } = useMyOrgPermissions(orgId);
  const { data: projectMembers, isLoading: loadingRoles } = useTeamProjectMembers(orgId);
  const editAny = can['task.editAny'];
  const canReview = useCallback((task: TeamTask) => canDecideReview(task, {
    me, isAdmin, editAny,
    projectRole: projectMembers?.find((m) => m.projectId === task.projectId && m.userId === me)?.role,
  }), [me, isAdmin, editAny, projectMembers]);
  const validatorRight = useCanDecideAsValidator(!loadingRoles && toValidate.some((task) => !canReview(task)));

  const myOpen = useMemo(() => {
    const active = new Set(projects.filter((p) => !p.archivedAt).map((p) => p.id));
    return sortOpenTasks(mine.filter((t) => !t.completed && active.has(t.projectId)));
  }, [mine, projects]);

  const missingIds = useMemo(() => {
    const have = new Set([...mine, ...toValidate].map((t) => t.id));
    const wanted = new Set([
      ...dependentIdsOf(myOpen, deps),
      ...unreadMentions(notifications).map((n) => n.taskId!),
    ]);
    return [...wanted].filter((id) => !have.has(id)).sort();
  }, [mine, toValidate, myOpen, deps, notifications]);
  const { data: byIds = [] } = useTeamTaskSlice(
    orgId,
    { ids: missingIds, limit: 100 },
    { enabled: missingIds.length > 0 },
  );

  const all = useMemo(
    () => listDecisions({
      me, myOpen, toValidate, deps, notifications, joinRequests, coverRequests, canReview, validatorRight,
      known: [...mine, ...toValidate, ...byIds],
    }),
    [me, myOpen, toValidate, deps, notifications, joinRequests, coverRequests, canReview, validatorRight, mine, byIds],
  );
  const hidden = useSyncExternalStore(subscribe, snapshot, snapshot);
  const items = useMemo(() => all.filter((d) => !hidden.has(d.key)), [all, hidden]);
  const isLoading = !!me && (loadingProjects || loadingMine || loadingReviews || loadingRoles);

  // Ce que la source ne rend plus est oublié : revenu plus tard, il se redécide.
  useEffect(() => {
    if (isLoading) return;
    const present = new Set(all.map((d) => d.key));
    const stale = [...snapshot()].filter((k) => !present.has(k));
    if (stale.length > 0) publish(new Set([...snapshot()].filter((k) => present.has(k))));
  }, [all, isLoading]);

  return { items, count: items.length, isLoading };
}
