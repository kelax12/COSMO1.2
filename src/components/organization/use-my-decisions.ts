// ═══════════════════════════════════════════════════════════════════
// Combien d'éléments attendent MA décision : la seule pastille de la
// navigation d'entreprise, sur Aperçu.
//
// MÊME source que la carte « En attente de moi » de l'Aperçu : les dérivations
// pures de `my-work.helpers.ts`, nourries par les mêmes lectures (mêmes clés de
// cache que `MyWorkTab`). ❌ Ne pas compter autrement ici : les deux nombres
// doivent toujours être égaux. Un nouveau type d'élément s'ajoute dans
// `countDecisions`, que la carte peut appeler aussi.
//
// Le nombre baisse quand l'élément est TRAITÉ (validé, renvoyé, répondu,
// débloqué), jamais à l'ouverture de la cloche (`markOrgNotificationsRead`
// laisse les mentions non lues).
// ═══════════════════════════════════════════════════════════════════
import { useMemo } from 'react';
import { startOfDay, subDays } from 'date-fns';
import {
  useTeamProjects, useTeamTaskDependencies, useTeamTaskSlice,
  type TeamTask, type TeamTaskDependency,
} from '@/modules/team-projects';
import { useOrgNotifications, type OrgNotification } from '@/modules/organizations';
import { computeBlocking, dependentIdsOf, reviewsForMe, unreadMentions } from './my-work.helpers';

export interface DecisionSources {
  me: string;
  /** Mes tâches ouvertes, dans un projet actif. */
  open: TeamTask[];
  deps: TeamTaskDependency[];
  /** Tâches en revue dont je suis le validateur. */
  toValidate: TeamTask[];
  notifications: OrgNotification[];
  /** Toutes les tâches connues : une mention sur une tâche illisible ne compte pas. */
  known: Map<string, TeamTask>;
}

export const countDecisions = ({ me, open, deps, toValidate, notifications, known }: DecisionSources): number =>
  reviewsForMe(toValidate, me).length
  + unreadMentions(notifications).filter((n) => known.has(n.taskId!)).length
  + computeBlocking(open, deps, [...known.values()], me).length;

export function useMyDecisionCount(orgId: string, userId: string | undefined): number {
  const me = userId ?? '';
  // Même borne que `MyWorkTab` (elle entre dans la clé de cache).
  const since = useMemo(() => startOfDay(subDays(new Date(), 30)).toISOString(), []);
  const { data: projects = [] } = useTeamProjects(orgId);
  const { data: mine = [] } = useTeamTaskSlice(orgId, { assigneeId: me, openOrCompletedSince: since }, { enabled: !!me });
  const { data: toValidate = [] } = useTeamTaskSlice(orgId, { validatorId: me, status: 'review', limit: 50 }, { enabled: !!me });
  const { data: deps = [] } = useTeamTaskDependencies(orgId);
  const { data: notifications = [] } = useOrgNotifications(orgId);

  const open = useMemo(() => {
    const active = new Set(projects.filter((p) => !p.archivedAt).map((p) => p.id));
    return mine.filter((task) => !task.completed && active.has(task.projectId));
  }, [mine, projects]);
  const held = useMemo(() => new Map([...toValidate, ...mine].map((task) => [task.id, task])), [toValidate, mine]);
  const missingIds = useMemo(
    () => [...new Set([...dependentIdsOf(open, deps), ...unreadMentions(notifications).map((n) => n.taskId!)])]
      .filter((id) => !held.has(id))
      .sort(),
    [open, deps, notifications, held],
  );
  const { data: others = [] } = useTeamTaskSlice(orgId, { ids: missingIds, limit: 100 }, { enabled: missingIds.length > 0 });

  return useMemo(
    () => countDecisions({
      me, open, deps, toValidate, notifications,
      known: new Map([...held.values(), ...others].map((task) => [task.id, task])),
    }),
    [me, open, deps, toValidate, notifications, held, others],
  );
}
