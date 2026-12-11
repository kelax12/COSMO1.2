// ═══════════════════════════════════════════════════════════════════
// Éléments en attente de la boîte de réception, et leur total.
//
// Sorti de `InboxMenu` pour le menu compte (mig. 269, lot 2) : la bulle, la
// pastille de l'avatar et l'entrée « Boîte de réception » lisent le MÊME
// calcul, donc le même chiffre. Les requêtes sont celles de la bulle (cache
// React Query partagé), mais montées dans `Layout` elles partent sur toutes
// les pages : coût à mesurer avant main.
// ═══════════════════════════════════════════════════════════════════

import { useEffect, useMemo, useState } from 'react';
import { useIsDemo } from '@/lib/app-mode.store';
import { ACK_SHARES_EVENT, getAcknowledgedShares } from '@/lib/acknowledged-shares';
import { useAuth } from '@/modules/auth/AuthContext';
import {
  useFriendRequests,
  useIncomingSharedLists,
  useRelatedTaskShares,
  type PendingFriendRequest,
} from '@/modules/friends';
import {
  useActiveOrganization,
  useMyOrgInvitations,
  useMyOrgRemovalNotices,
  useMyUnreadMentions,
  useOrgJoinRequests,
} from '@/modules/organizations';
import { usePendingSharedTasks, useTasks, type Task } from '@/modules/tasks';

export function useInboxItems() {
  const { user } = useAuth();
  const isDemo = useIsDemo();
  const { data: requests = [] } = useFriendRequests();
  const { data: tasks = [] } = useTasks();
  const { data: pendingShared = [] } = usePendingSharedTasks();
  const { data: relatedShares = [] } = useRelatedTaskShares();
  const { data: incomingLists = [] } = useIncomingSharedLists();
  const { activeOrg } = useActiveOrganization();
  const isOrgAdmin = activeOrg?.myRole === 'admin';
  const { data: joinRequests = [] } = useOrgJoinRequests(isOrgAdmin ? activeOrg?.id : undefined);
  const { data: orgInvitations = [] } = useMyOrgInvitations();
  const { data: removalNotices = [] } = useMyOrgRemovalNotices();
  const mentions = useMyUnreadMentions();

  // Acquittements locaux de la démo (cf. lib/acknowledged-shares) : relus à
  // chaque acquittement, d'où qu'il vienne.
  const [ackVersion, setAckVersion] = useState(0);
  useEffect(() => {
    const bump = () => setAckVersion((v) => v + 1);
    window.addEventListener(ACK_SHARES_EVENT, bump);
    return () => window.removeEventListener(ACK_SHARES_EVENT, bump);
  }, []);

  const incomingRequests = useMemo(() => {
    // Dédoublonnage par expéditeur : friend_requests peut contenir plusieurs
    // lignes pending pour le même couple (sender, receiver) après des
    // double-clics / retries. On ne montre qu'une demande par expéditeur.
    const seen = new Set<string>();
    return requests.filter((r: PendingFriendRequest) => {
      if (r.status !== 'pending' || !r.senderEmail) return false;
      const key = (r.senderId || r.senderEmail).toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [requests]);

  // Tâches reçues d'un ami et pas encore acquittées : `sharedBy` renseigné et
  // différent de l'utilisateur courant. (En mode démo `sharedBy` est stocké ;
  // en Supabase il est dérivé de la propriété de la tâche → on persiste
  // l'acquittement localement pour les sortir de la boîte de réception.)
  const tasksToAccept = useMemo(() => {
    if (isDemo) {
      const ack = getAcknowledgedShares(user?.id);
      return tasks.filter(
        (t) => !!t.sharedBy && t.sharedBy !== user?.name && !t.completed && !ack.has(t.id)
      );
    }
    // Prod : la RPC dediee (mig. 103). `useTasks()` ne contient PLUS les
    // partages non acceptes — les filtrer depuis cette liste ne renverrait
    // jamais rien. Le filtre `relatedShares` reste en garde-fou pour une
    // instance ou la migration n'est pas encore appliquee : la RPC et le
    // filtre disent alors la meme chose, et l'union ne double aucune ligne.
    const pendingIds = new Set(
      relatedShares.filter((s) => s.friendId === user?.id && !s.accepted).map((s) => s.taskId)
    );
    const byId = new Map<string, Task>();
    for (const t of pendingShared) if (!t.completed) byId.set(t.id, t);
    for (const t of tasks) if (pendingIds.has(t.id) && !t.completed) byId.set(t.id, t);
    return [...byId.values()];
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `ackVersion` est declare EN TROP, pas en moins : c est un compteur
       d invalidation du mode demo, qu ESLint ne peut pas relier au corps. Les
       trois sources reelles (`tasks`, `pendingShared`, `relatedShares`) sont
       toutes dans la liste : aucune valeur lue ne peut y perimer. */
  }, [tasks, pendingShared, relatedShares, isDemo, user?.name, user?.id, ackVersion]);

  const pendingJoinRequests = isOrgAdmin ? joinRequests : [];
  const total =
    incomingRequests.length +
    tasksToAccept.length +
    incomingLists.length +
    pendingJoinRequests.length +
    orgInvitations.length +
    removalNotices.length +
    mentions.length;

  return {
    incomingRequests,
    tasksToAccept,
    incomingLists,
    pendingJoinRequests,
    orgInvitations,
    removalNotices,
    total,
  };
}

/** Total de la boîte : pastille de l'avatar, entrée du menu, bouton de l'Aperçu. */
export function useInboxPendingCount(): number {
  return useInboxItems().total;
}
