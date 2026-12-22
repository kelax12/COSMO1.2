// Quels widgets de l'Aperçu n'ont rien à montrer : absents hors édition.
// `kpi` et `note` (son bouton « Nouvelle note ») ont toujours quelque chose.
import type { TeamProject, TeamTask, TeamTaskActivity } from '@/modules/team-projects';
import type { EmailInvitation } from '@/modules/organizations/governance.types';
import { recentItems } from './apercu-activity.helpers';
import { deadlineBuckets } from './apercu-new-widgets.helpers';
import type { WidgetId } from './apercu-widgets';

type List = readonly unknown[];

interface Sources {
  open: TeamTask[];
  load: { tasks: number };
  agendaEvents: List;
  krs: List;
  myProjects: List;
  waitingOn: List;
  activity: TeamTaskActivity[];
  orgEvents: List;
  mentionRows: List;
  blocking: List;
  teamLoads: List;
  teamLate: List;
  okrs: List;
  risky: List;
  orgOverdue: number;
  activeProjects: TeamProject[];
  teamOpen: TeamTask[];
  allProjects: List;
  orphans: List;
  invitations: readonly EmailInvitation[];
}

export function emptyWidgets(s: Sources, now: number = Date.now()): Partial<Record<WidgetId, boolean>> {
  const none = (list: List) => list.length === 0;
  return {
    tasks: none(s.open),
    load: s.load.tasks === 0,
    agenda: none(s.agendaEvents),
    krs: none(s.krs),
    projects: none(s.myProjects),
    waitingOn: none(s.waitingOn),
    activity: none(recentItems(s.activity)),
    orgEvents: none(s.orgEvents),
    deadlines: deadlineBuckets(s.open).every((b) => none(b.tasks)),
    mentions: none(s.mentionRows),
    blockedByMe: none(s.blocking),
    teamLoad: none(s.teamLoads),
    teamOverdue: none(s.teamLate),
    companyOkrs: none(s.okrs),
    orgHealth: none(s.risky) && s.orgOverdue === 0
      && !s.activeProjects.some((p) => p.health === 'off_track')
      && !s.teamOpen.some((t) => t.status === 'blocked'),
    riskProjects: none(s.allProjects),
    unassigned: none(s.orphans),
    invitations: !s.invitations.some((i) => !i.claimedAt && Date.parse(i.expiresAt) > now),
  };
}
