// La lecture de « À décider ». Mêmes clés React Query que l'Aperçu : appelée
// ailleurs (navigation), elle ne relit rien de plus sur cet écran.
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useCanDecideAsValidator, useTeamProjectMembers, useTeamTaskSlice, type TeamTask } from '@/modules/team-projects';
import { useMyOrgPermissions, useOrgJoinRequests, useOrgMembers, useOrgNotifications } from '@/modules/organizations';
import { useAbsenceCoverRequests, useOrgAbsences } from '@/modules/org-absences';
import { canDecideReview, listDecisions, type Decision } from './apercu-decisions';
import { unreadMentions } from './my-work.helpers';

// Lignes traitées pendant cette visite : elles quittent la liste ET le compte
// tout de suite, et y reviennent si le serveur refuse ou sur « Annuler ».
// En mémoire seulement.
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
  /** `items.length` : LE nombre de « À décider ». Rien tant que ça charge : jamais un total partiel. */
  count: number;
  isLoading: boolean;
  /** Une source n'a jamais pu être lue : la liste est incomplète, « rien à décider » serait faux. */
  isError: boolean;
  /** Tout est lu, et rien n'attend. */
  isEmpty: boolean;
  retry: () => void;
}

/** Vrai jusqu'à ce que toutes les sources aient répondu UNE fois pour `key` :
 *  une relecture (nouvelle mention) ne vide plus la liste ni la pastille. */
function useFirstLoad(key: string, pending: boolean): boolean {
  const [readyFor, setReadyFor] = useState('');
  if (!pending && readyFor !== key) setReadyFor(key);
  return pending && readyFor !== key;
}

export function useApercuDecisions(orgId: string, currentUserId: string | undefined): ApercuDecisions {
  const me = currentUserId ?? '';
  const membersQuery = useOrgMembers(orgId || undefined);
  const { data: members = [], isLoading: loadingMembers } = membersQuery;
  const isAdmin = members.some((m) => m.userId === me && m.role === 'admin');
  const reviewsQuery = useTeamTaskSlice(
    orgId,
    { validatorId: me, status: 'review', limit: 200 },
    { enabled: !!me && !!orgId },
  );
  const { data: toValidate = [], isLoading: loadingReviews } = reviewsQuery;
  const inboxQuery = useOrgNotifications(orgId);
  const { data: notifications = [], isLoading: loadingInbox } = inboxQuery;
  const joinsQuery = useOrgJoinRequests(isAdmin ? orgId : undefined);
  const { data: joinRequests = [], isLoading: loadingJoins } = joinsQuery;
  const coverRequests = useAbsenceCoverRequests(isAdmin ? orgId : undefined);
  const absencesQuery = useOrgAbsences(isAdmin ? orgId : undefined);
  const { isLoading: loadingAbsences } = absencesQuery;
  const { can } = useMyOrgPermissions(orgId);
  const { data: projectMembers, isLoading: loadingRoles } = useTeamProjectMembers(orgId);
  const editAny = can['task.editAny'];
  const canReview = useCallback((task: TeamTask) => canDecideReview(task, {
    me, isAdmin, editAny,
    projectRole: projectMembers?.find((m) => m.projectId === task.projectId && m.userId === me)?.role,
  }), [me, isAdmin, editAny, projectMembers]);
  const validatorRight = useCanDecideAsValidator(!loadingRoles && toValidate.some((task) => !canReview(task)));

  const missingIds = useMemo(() => {
    const have = new Set(toValidate.map((t) => t.id));
    return [...new Set(unreadMentions(notifications).map((n) => n.taskId!))].filter((id) => !have.has(id)).sort();
  }, [toValidate, notifications]);
  const mentionsQuery = useTeamTaskSlice(
    orgId,
    { ids: missingIds, limit: 100 },
    { enabled: missingIds.length > 0 },
  );
  const { data: byIds = [], isLoading: loadingMentions } = mentionsQuery;

  const all = useMemo(
    () => listDecisions({
      me, toValidate, notifications, joinRequests, coverRequests, canReview, validatorRight,
      known: [...toValidate, ...byIds],
    }),
    [me, toValidate, notifications, joinRequests, coverRequests, canReview, validatorRight, byIds],
  );
  const hidden = useSyncExternalStore(subscribe, snapshot, snapshot);
  const isLoading = useFirstLoad(`${orgId}:${me}`, [
    loadingReviews, loadingRoles, loadingMembers, loadingInbox, loadingJoins, loadingAbsences, loadingMentions,
  ].some(Boolean) && !!me);
  const items = useMemo(() => (isLoading ? [] : all.filter((d) => !hidden.has(d.key))), [all, hidden, isLoading]);

  // Ce que la source ne rend plus est oublié : revenu plus tard, il se redécide.
  useEffect(() => {
    if (isLoading) return;
    const present = new Set(all.map((d) => d.key));
    const stale = [...snapshot()].filter((k) => !present.has(k));
    if (stale.length > 0) publish(new Set([...snapshot()].filter((k) => present.has(k))));
  }, [all, isLoading]);

  const failed = [membersQuery, reviewsQuery, inboxQuery, joinsQuery, absencesQuery, mentionsQuery]
    .filter((q) => q.isError && q.data === undefined);
  return {
    items, count: items.length, isLoading,
    isError: failed.length > 0,
    isEmpty: !isLoading && failed.length === 0 && items.length === 0,
    retry: () => { for (const q of failed) void q.refetch(); },
  };
}
