// ═══════════════════════════════════════════════════════════════════
// Tâches liées à un ami : celles que je lui ai partagées, celles qu'il m'a
// partagées. Sorti de `InboxMenu` (aperçu du retrait d'un ami) pour le profil
// d'un ami (mig. 269, lot 4, « tâches partagées entre nous ») : un seul
// calcul pour les deux écrans.
// ═══════════════════════════════════════════════════════════════════
import { useMemo } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useFriends, useRelatedTaskShares } from '@/modules/friends';
import { useTasks, type Task } from '@/modules/tasks';

export interface FriendTaskLinks {
  /** Mes tâches partagées avec lui : il en perdrait l'accès. */
  ownedShared: Task[];
  /** Ses tâches partagées avec moi : j'en perdrais l'accès. */
  received: Task[];
}

/** `friendId` : id de ligne `friends` ou id de compte ; `null` = rien. */
export function useFriendTaskLinks(friendId: string | null): FriendTaskLinks {
  const { user } = useAuth();
  const { data: friends = [] } = useFriends();
  const { data: relatedShares = [] } = useRelatedTaskShares();
  const { data: tasks = [] } = useTasks();

  return useMemo(() => {
    if (!friendId) return { ownedShared: [], received: [] };
    const friend = friends.find((f) => f.id === friendId || f.userId === friendId);
    const friendIds = new Set<string>([friendId]);
    if (friend?.userId) friendIds.add(friend.userId);
    if (friend?.id) friendIds.add(friend.id);
    const me = user?.id;
    const byId = new Map(tasks.map((t) => [t.id, t]));

    const ownedIds = new Set<string>();
    const receivedIds = new Set<string>();
    relatedShares.forEach((s) => {
      if (s.sharedBy === me && friendIds.has(s.friendId)) ownedIds.add(s.taskId);
      if (friendIds.has(s.sharedBy) && s.friendId === me) receivedIds.add(s.taskId);
    });
    // Démo : la tâche reçue porte le nom du partageur dans `sharedBy`.
    tasks.forEach((t) => {
      if (t.sharedBy && friend && t.sharedBy === friend.name) receivedIds.add(t.id);
    });

    const pick = (ids: Set<string>) => [...ids].map((id) => byId.get(id)).filter((t): t is Task => !!t);
    return { ownedShared: pick(ownedIds), received: pick(receivedIds) };
  }, [friendId, friends, relatedShares, tasks, user?.id]);
}
