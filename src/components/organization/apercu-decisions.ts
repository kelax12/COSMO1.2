// « À décider » : ce qui attend MA décision. UNE liste, dont le nombre est la
// longueur : le bloc de l'Aperçu, les chiffres clés et la navigation lisent la
// même (`useApercuDecisions`). Aucune autre dérivation ailleurs.
import type { OrgJoinRequest, OrgNotification } from '@/modules/organizations';
import type { OrgAbsence } from '@/modules/org-absences';
import type { TeamTask, TeamTaskDependency } from '@/modules/team-projects';
import { deadlineDayKey } from '@/lib/deadline';
import { computeBlocking, localDay, reviewsForMe, unreadMentions } from './my-work.helpers';

/** Lignes montrées avant « Tout voir ». */
export const DECISIONS_PREVIEW = 5;

interface Base {
  key: string;
  /** Jour 'YYYY-MM-DD' de l'échéance en jeu, '' sans échéance. */
  due: string;
  /**
   * Départage à urgence égale (ISO, le plus ancien d'abord). Une date qui ne
   * bouge pas : sur « Annuler », la ligne revient à SA place.
   */
  since: string;
}

export type Decision = Base & (
  /** J'en suis le validateur et elle est en revue. `actionable` : la base me laisse décider ; `asValidator` : à ce seul titre (mig. 282). */
  | { kind: 'review'; task: TeamTask; actionable: boolean; asValidator: boolean }
  /** Ma tâche, encore ouverte, en retient d'autres. */
  | { kind: 'blocking'; task: TeamTask; waiting: TeamTask[] }
  /** Demande d'adhésion (administrateur). */
  | { kind: 'join'; request: OrgJoinRequest }
  /** Relais demandé pendant une absence (administrateur). */
  | { kind: 'absence'; absence: OrgAbsence }
  /** Mention non lue. */
  | { kind: 'mention'; task: TeamTask; notification: OrgNotification }
);

export interface DecisionSources {
  me: string;
  /** Mes tâches ouvertes, projets actifs seulement. */
  myOpen: TeamTask[];
  toValidate: TeamTask[];
  deps: TeamTaskDependency[];
  /** Tâches connues : celles qui attendent les miennes, celles des mentions. */
  known: TeamTask[];
  notifications: OrgNotification[];
  joinRequests: OrgJoinRequest[];
  coverRequests?: OrgAbsence[];
  /** Puis-je valider ou refuser cette tâche ? Absent : oui. */
  canReview?: (task: TeamTask) => boolean;
  /** Le validateur peut décider sans autre droit (mig. 282 appliquée). */
  validatorRight?: boolean;
}

/**
 * Miroir de `team_tasks_update` (mig. 190) et de `enforce_team_task_project_role` :
 * être validateur ne donne aucun droit d'écriture sur la tâche. Il décide par
 * `decide_team_task_review` (mig. 282, `validatorRight`).
 */
export function canDecideReview(
  task: TeamTask,
  ctx: { me: string; isAdmin: boolean; editAny: boolean; projectRole?: 'lead' | 'contributor' | 'viewer' | null },
): boolean {
  if (ctx.isAdmin) return true;
  const assigned = task.assigneeIds.includes(ctx.me);
  if (ctx.projectRole === 'viewer' && !assigned) return false;
  return ctx.editAny || assigned || task.createdBy === ctx.me || ctx.projectRole === 'lead' || ctx.projectRole === 'contributor';
}

/** À échéance égale : ce qui retient le plus de monde d'abord. */
const KIND_RANK: Record<Decision['kind'], number> = { blocking: 0, review: 1, absence: 2, join: 3, mention: 4 };

/**
 * La règle d'urgence : d'abord ce dont l'échéance est atteinte (la plus
 * ancienne en tête), puis par type (`KIND_RANK`), puis ce qui attend depuis le
 * plus longtemps.
 */
export const compareDecisions = (today: string) => (a: Decision, b: Decision): number => {
  const late = (d: Decision) => !!d.due && d.due <= today;
  if (late(a) !== late(b)) return late(a) ? -1 : 1;
  if (late(a) && a.due !== b.due) return a.due < b.due ? -1 : 1;
  return KIND_RANK[a.kind] - KIND_RANK[b.kind] || a.since.localeCompare(b.since) || a.key.localeCompare(b.key);
};

const earliest = (tasks: TeamTask[]): string =>
  tasks.map((t) => deadlineDayKey(t.deadline)).filter(Boolean).sort()[0] ?? '';

export function listDecisions(s: DecisionSources, now: Date = new Date()): Decision[] {
  const byId = new Map(s.known.map((t) => [t.id, t]));
  const out: Decision[] = [];

  for (const task of reviewsForMe(s.toValidate, s.me)) {
    const canWrite = s.canReview?.(task) ?? true;
    const asValidator = !canWrite && !!s.validatorRight;
    out.push({ kind: 'review', key: `review:${task.id}`, task, actionable: canWrite || asValidator, asValidator, due: earliest([task]), since: task.createdAt });
  }
  // Une de mes tâches déjà en validation n'attend plus rien de moi.
  const mine = s.myOpen.filter((t) => t.status !== 'review');
  for (const { mine: task, waiting } of computeBlocking(mine, s.deps, s.known, s.me)) {
    out.push({ kind: 'blocking', key: `blocking:${task.id}`, task, waiting, due: earliest([task, ...waiting]), since: task.createdAt });
  }
  for (const request of s.joinRequests) {
    out.push({ kind: 'join', key: `join:${request.id}`, request, due: '', since: request.requestedAt });
  }
  for (const absence of s.coverRequests ?? []) {
    out.push({ kind: 'absence', key: `absence:${absence.id}`, absence, due: absence.startDay, since: absence.coverRequestedAt ?? absence.startDay });
  }
  for (const notification of unreadMentions(s.notifications)) {
    const task = byId.get(notification.taskId!);
    if (task) out.push({ kind: 'mention', key: `mention:${notification.id}`, task, notification, due: earliest([task]), since: notification.createdAt });
  }
  return out.sort(compareDecisions(localDay(now)));
}
