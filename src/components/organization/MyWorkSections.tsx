import { Suspense, useMemo, type ReactNode } from 'react';
import {
  useTeamTaskSlice,
  type TeamProject,
  type TeamTask,
  type TeamTaskActivity,
  type TeamTaskDependency,
} from '@/modules/team-projects';
import type { TeamOKR } from '@/modules/team-okrs';
import type { OrgMember, OrgNotification } from '@/modules/organizations';
import type { OrgTeamMember } from '@/modules/org-teams';
import { useEmailInvitations } from '@/modules/organizations/governance.hooks';
import { emptyWidgets } from './apercu-empty';
import ApercuDecisions from './ApercuDecisions';
import { useApercuDecisions } from './apercu-decisions.hooks';
import { MyKeyResultsCard, MyProjectsCard } from './MyWorkCards';
import { WaitingOnOthersCard, WeekLoadCard } from './MyWorkExtraCards';
import { buildOrgEvents } from './org-events.helpers';
import { useNavigate } from 'react-router';
import type { CalendarEvent } from '@/modules/events';
import ApercuWidgetGrid from './ApercuWidgetGrid';
import type { TemplateId } from './apercu-templates';
import type { PlacedWidget, WidgetId, WidgetSize } from './apercu-widgets';
import { useApercuCatalog } from './use-apercu-catalog';
import { AgendaCompact, KpiCompact, KpiTiles, TasksCompact } from './MyWorkCompactAction';
import { KrsCompact, OrgEventsCompact, ProjectsCompact, WaitingOnCompact } from './MyWorkCompactContext';
import { buildOrgLink } from './deep-link.helpers';
import { BlockedByMeWidget, DeadlinesWidget } from './MyWorkDeadlineWidgets';
import { ActivityWidget } from './MyWorkActivityWidget';
import { recentItems } from './apercu-activity.helpers';
import { MentionsWidget, NoteWidget } from './MyWorkSocialWidgets';
import { OkrsWidget, TeamLoadWidget, TeamOverdueWidget } from './MyWorkTeamWidgets';
import { InvitationsWidget, OrgHealthWidget, RiskProjectsWidget, UnassignedWidget } from './MyWorkAdminWidgets';
import { isTaskOverdue, myTeam, projectsByOverdue, riskyProjects as riskyProjectsOf, teamLoad as teamLoadOf, teamOverdue as teamOverdueOf, unassignedTasks } from './apercu-team.helpers';
import { KpiStrip } from './MyWorkKpiStrip';
import { AgendaEventsCard } from './MyWorkAgendaCard';
import { useTeamTasksBulk } from './use-team-tasks-bulk';
import { useCompanyOkrRows } from './use-okr-figures';
import { TeamTasksBulkLayer } from './team-tasks-bulk.lazy';
import {
  computeBlocking,
  dependencyIdsOf,
  dependentIdsOf,
  myKeyResults,
  projectPeople,
  summarizeMyProjects,
  unreadMentions,
  waitingOnOthers,
  weekLoad,
} from './my-work.helpers';

export interface MyWorkSectionsProps {
  orgId: string;
  currentUserId?: string;
  /** Mes tâches ouvertes, triées, projets actifs seulement. */
  open: TeamTask[];
  /** Toutes les lignes lues par l'Aperçu, pour nommer ce qu'on connaît déjà. */
  mine: TeamTask[];
  upcoming: TeamTask[];
  createdInReview: TeamTask[];
  /** Accueil (checklist, nouvel arrivant), placé SOUS « À décider ». */
  hints?: ReactNode;
  /** Tâches ouvertes que j'ai créées (« J'attends quelqu'un »). */
  delegated: TeamTask[];
  activity: TeamTaskActivity[];
  deps: TeamTaskDependency[];
  notifications: OrgNotification[];
  okrs: TeamOKR[];
  projects: TeamProject[];
  members: OrgMember[];
  hasAny: boolean;
  estimated: number;
  /** Mêmes événements que la carte agenda, pour les formats petit et moyen. */
  agendaEvents: CalendarEvent[];
  overdueCount: number;
  /** Mes tâches terminées sur la fenêtre lue, pour la barre de l'en-tête. */
  doneCount: number;
  nextDeadline: TeamTask | null;
  onToggle: (task: TeamTask) => void;
  onOpenTask: (task: TeamTask) => void;
  /** Reporter d'un jour (widget « Mes échéances »). */
  onPostpone: (task: TeamTask) => void;
  /** Tâches ouvertes de l'organisation (widgets d'équipe et d'administration). */
  teamOpen: TeamTask[];
  /** Appartenances d'équipe : « mon équipe » = celles dont je suis responsable. */
  teamMembers: OrgTeamMember[];
  /** Modèle du rôle : recommandé dans le choix des modèles, remis par « Réinitialiser ». */
  roleTemplate: TemplateId;
  /** Disposition des widgets, tenue par `MyWorkTab` (préférence par personne). */
  layout: PlacedWidget[];
  onLayoutChange: (next: PlacedWidget[]) => void;
}

/**
 * Tout ce que l'Aperçu DÉRIVE et PEINT sous la carte de synthèse, chargé à
 * part de `MyWorkTab` (qui garde les lectures, la synthèse et la checklist).
 *
 * ⚠️ Pourquoi ce découpage plutôt que rendre `MyWorkTab` paresseux : essayé le
 *, et mesuré. `MyWorkTab` importe `TeamTaskModal`, donc `popover` ;
 * en faire une entrée dynamique a déplacé Popper (radix + floating-ui) hors de
 * `dropdown-menu` vers un chunk commun, et le lot `index` a pris 12 ko pour en
 * rendre 3 au chunk de la page. Rien de ce qui est chargé ici ne tire de
 * radix : le graphe des chunks partagés ne bouge pas.
 *
 * Le chunk part dès l'évaluation de `MyWorkTab` (préchargement), en parallèle
 * des requêtes : son attente est couverte par le squelette de données.
 */
const MyWorkSections = ({
  orgId, currentUserId, open, mine, upcoming, createdInReview, delegated,
  activity, deps, notifications, okrs, projects, members,
  overdueCount, doneCount, nextDeadline, onToggle, onOpenTask, hints,
  layout, onLayoutChange, agendaEvents, onPostpone, teamOpen, roleTemplate, teamMembers,
}: MyWorkSectionsProps) => {
  const me = currentUserId ?? '';
  const catalog = useApercuCatalog();
  const activeProjectIds = useMemo(
    () => new Set(projects.filter((p) => !p.archivedAt).map((p) => p.id)),
    [projects],
  );
  const projectById = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects]);
  // Actions groupées sur « Mes tâches », comme partout où il y a une liste.
  const bulk = useTeamTasksBulk(orgId, open);
  const mentions = useMemo(() => unreadMentions(notifications), [notifications]);

  // Tâches à nommer sans les avoir encore : celles qui attendent les miennes,
  // celles du fil d'activité, celles où l'on m'a cité. Une seule lecture par
  // identifiants, triés pour que la clé de cache ne bouge pas.
  const known = useMemo(() => {
    const map = new Map<string, TeamTask>();
    for (const list of [delegated, createdInReview, upcoming, mine]) {
      for (const task of list) map.set(task.id, task);
    }
    return map;
  }, [delegated, createdInReview, upcoming, mine]);
  const missingIds = useMemo(() => {
    const wanted = new Set([
      ...dependentIdsOf(open, deps),
      ...dependencyIdsOf(open, deps),
      ...recentItems(activity).map((i) => i.taskId),
      ...mentions.map((n) => n.taskId!),
    ]);
    return [...wanted].filter((id) => !known.has(id)).sort();
  }, [open, deps, activity, mentions, known]);
  const { data: byIds = [] } = useTeamTaskSlice(
    orgId,
    { ids: missingIds, limit: 100 },
    { enabled: missingIds.length > 0 },
  );
  const taskById = useMemo(() => {
    const map = new Map(known);
    for (const task of byIds) map.set(task.id, task);
    return map;
  }, [known, byIds]);

  const blocking = useMemo(() => computeBlocking(open, deps, [...taskById.values()], me), [open, deps, taskById, me]);
  const mentionRows = useMemo(
    () => mentions.flatMap((n) => {
      const task = taskById.get(n.taskId!);
      return task ? [{ notification: n, task }] : [];
    }),
    [mentions, taskById],
  );
  const myProjects = useMemo(() => summarizeMyProjects(open, projects), [open, projects]);
  const people = useMemo(() => projectPeople([...taskById.values()], me), [taskById, me]);
  const krs = useMemo(() => myKeyResults(okrs, me), [okrs, me]);
  const load = useMemo(() => weekLoad(open), [open]);
  const waitingOn = useMemo(
    () => waitingOnOthers(open, deps, [...taskById.values()], delegated, me),
    [open, deps, taskById, delegated, me],
  );
  // La démo nomme le compte courant « Vous » / « You » : « Bonjour Vous. »
  // ne se dit pas, on retombe alors sur le salut neutre.
  const ownName = members.find((m) => m.userId === me)?.displayName.split(' ')[0] || null;
  const firstName = ownName && !/^(vous|you)$/i.test(ownName) ? ownName : null;

  // Prochains événements de l'ENTREPRISE : échéances des tâches ouvertes
  // (tous assignés) + fins d'OKR, 6 max, en frise (OrgEventsTimeline).
  const orgEvents = useMemo(
    () => buildOrgEvents(upcoming, okrs, activeProjectIds, new Map(projects.map((p) => [p.id, p.name]))),
    [upcoming, okrs, activeProjectIds, projects],
  );

  const navigate = useNavigate();
  // Le même nombre que le bloc « À décider » et la navigation.
  const { count: waitingCount } = useApercuDecisions(orgId, currentUserId);
  const seeTasks = () => navigate(buildOrgLink('tasks'));
  const myTaskIdSet = useMemo(() => new Set(mine.map((t) => t.id)), [mine]);

  // Équipe et administration (modèles chef d'équipe / admin).
  const team = useMemo(() => myTeam(members, me, teamMembers), [members, me, teamMembers]);
  const teamLoads = useMemo(() => teamLoadOf(team, teamOpen), [team, teamOpen]);
  const teamLate = useMemo(() => teamOverdueOf(team, teamOpen), [team, teamOpen]);
  const companyOkrRows = useCompanyOkrRows(orgId, okrs);
  const risky = useMemo(() => riskyProjectsOf(projects, teamOpen), [projects, teamOpen]);
  const allProjects = useMemo(() => projectsByOverdue(projects, teamOpen), [projects, teamOpen]);
  const orphans = useMemo(() => unassignedTasks(teamOpen, activeProjectIds), [teamOpen, activeProjectIds]);
  const orgOverdue = useMemo(() => teamOpen.filter((t) => isTaskOverdue(t)).length, [teamOpen]);
  const activeProjects = useMemo(() => projects.filter((p) => !p.archivedAt && !p.isTemplate), [projects]);
  const openOkr = (okrId: string) => navigate(buildOrgLink('okr', { okr: okrId }));

  /**
   * Formats petit et moyen (règle des maquettes) : la taille
   * change la présentation, jamais l'accès. Chaque élément garde son action,
   * le reste se parcourt avec ‹ 1/N ›. `undefined` = ce widget n'a pas de
   * rendu compact propre, on retombe sur la carte complète.
   */
  const renderCompact = (id: WidgetId, size: 'small' | 'medium'): ReactNode | undefined => {
    switch (id) {
      case 'kpi':
        return (
          <KpiCompact
            waiting={waitingCount}
            overdue={overdueCount}
            open={open.length}
            done={doneCount}
            nextDeadline={nextDeadline}
            onOpenTask={onOpenTask}
          />
        );
      case 'tasks':
        return <TasksCompact size={size} open={open} projectById={projectById} onToggle={onToggle} onOpenTask={onOpenTask} onSeeAll={seeTasks} />;
      case 'agenda':
        return <AgendaCompact size={size} events={agendaEvents} onSeeAll={() => navigate('/agenda')} />;
      case 'krs':
        return <KrsCompact size={size} items={krs} onOpen={(okrId) => navigate(buildOrgLink('okr', { okr: okrId }))} />;
      case 'projects':
        return (
          <ProjectsCompact
            size={size}
            summaries={myProjects}
            onOpen={(projectId) => navigate(buildOrgLink('projects', { project: projectId }))}
            onSeeAll={() => navigate(buildOrgLink('projects'))}
          />
        );
      case 'waitingOn':
        return <WaitingOnCompact size={size} entries={waitingOn} members={members} onOpenTask={onOpenTask} />;
      case 'activity':
        return <ActivityWidget size={size} activity={activity} myTaskIds={myTaskIdSet} me={me} members={members} taskById={taskById} onOpenTask={onOpenTask} />;
      case 'orgEvents':
        return (
          <OrgEventsCompact
            size={size}
            events={orgEvents}
            onOpen={(e) => {
              if (e.kind === 'okr') { navigate(buildOrgLink('okr', { okr: e.id.slice(4) })); return; }
              const task = taskById.get(e.id.slice(5));
              if (task) onOpenTask(task);
            }}
          />
        );
      default:
        return undefined;
    }
  };

  // Aperçu en widgets : chaque bloc d'avant est un widget que
  // la personne retire, ajoute, redimensionne et déplace. `null` = rien à
  // montrer (la grille affiche alors un cadre vide en mode édition).
  // ⚠️ L'agenda reste rendu sans condition : un nouvel arrivant sans tâche
  // doit aussi voir le sien.
  const renderWidget = (id: WidgetId, size: WidgetSize): ReactNode => {
    if (size !== 'large') {
      const compact = renderCompact(id, size);
      if (compact !== undefined) return compact;
    }
    switch (id) {
      case 'orgEvents':
        return (
          <OrgEventsCompact
            size="large"
            events={orgEvents}
            onOpen={(e) => {
              if (e.kind === 'okr') { navigate(buildOrgLink('okr', { okr: e.id.slice(4) })); return; }
              const task = taskById.get(e.id.slice(5));
              if (task) onOpenTask(task);
            }}
          />
        );
      case 'tasks':
        return <TasksCompact size="large" open={open} projectById={projectById} onToggle={onToggle} onOpenTask={onOpenTask} onSeeAll={seeTasks} />;
      case 'deadlines':
        return <DeadlinesWidget size={size} open={open} onToggle={onToggle} onOpenTask={onOpenTask} onPostpone={onPostpone} onSeeAll={seeTasks} />;
      case 'mentions':
        return <MentionsWidget size={size} orgId={orgId} mentions={mentionRows} members={members} onOpenTask={onOpenTask} />;
      case 'blockedByMe':
        return <BlockedByMeWidget size={size} blocking={blocking} members={members} onToggle={onToggle} onOpenTask={onOpenTask} />;
      case 'teamLoad':
        return <TeamLoadWidget size={size} loads={teamLoads} onSeeAll={() => navigate(buildOrgLink('members'))} />;
      case 'teamOverdue':
        return <TeamOverdueWidget size={size} groups={teamLate} onOpenTask={onOpenTask} />;
      case 'companyOkrs':
        return <OkrsWidget size={size} rows={companyOkrRows} onOpen={openOkr} />;
      case 'orgHealth':
        return (
          <OrgHealthWidget
            size={size}
            atRiskProjects={risky.length}
            struggling={activeProjects.filter((p) => p.health === 'off_track').length}
            overdue={orgOverdue}
            blockedTasks={teamOpen.filter((t) => t.status === 'blocked').length}
            onGo={(section) => navigate(buildOrgLink(section))}
          />
        );
      case 'riskProjects':
        return <RiskProjectsWidget size={size} rows={allProjects} onOpen={(projectId) => navigate(buildOrgLink('projects', { project: projectId }))} />;
      case 'unassigned':
        return <UnassignedWidget size={size} tasks={orphans} projectName={(id) => projectById.get(id)?.name} onOpenTask={onOpenTask} />;
      case 'invitations':
        return <InvitationsWidget size={size} orgId={orgId} onSeeAll={() => navigate(buildOrgLink('members'))} />;
      case 'note':
        return <NoteWidget size={size} orgId={orgId} userId={me} />;
      case 'kpi':
        return (
          <KpiStrip
            firstName={firstName}
            waiting={waitingCount}
            open={open.length}
            overdue={overdueCount}
            done={doneCount}
            nextDeadline={nextDeadline}
          >
            <KpiTiles waiting={waitingCount} overdue={overdueCount} open={open.length} done={doneCount} />
          </KpiStrip>
        );
      case 'load':
        return <WeekLoadCard load={load} />;
      case 'agenda':
        return <AgendaEventsCard events={agendaEvents} />;
      case 'krs':
        return krs.length > 0 ? <MyKeyResultsCard items={krs} /> : null;
      case 'projects':
        return myProjects.length > 0
          ? <MyProjectsCard summaries={myProjects} orgId={orgId} userId={currentUserId} people={people} members={members} />
          : null;
      case 'waitingOn':
        return <WaitingOnOthersCard entries={waitingOn} members={members} onOpenTask={onOpenTask} />;
      case 'activity':
        return <ActivityWidget size={size} activity={activity} myTaskIds={myTaskIdSet} me={me} members={members} taskById={taskById} onOpenTask={onOpenTask} />;
    }
  };

  const { data: invitations = [] } = useEmailInvitations(orgId, layout.some((w) => w.id === 'invitations'));
  const emptyWhen = emptyWidgets({ open, load, agendaEvents, krs, myProjects, waitingOn, activity, orgEvents, mentionRows, blocking,
    teamLoads, teamLate, okrs, risky, orgOverdue, activeProjects, teamOpen, allProjects, orphans, invitations });

  return (
    <>
      <ApercuDecisions orgId={orgId} currentUserId={currentUserId} members={members} onOpenTask={onOpenTask} />
      <div className="m-sheet md:contents">
      {hints}

      <ApercuWidgetGrid layout={layout} onChange={onLayoutChange} renderWidget={renderWidget} isEmpty={(id) => !!emptyWhen[id]} roleTemplate={roleTemplate} catalog={catalog} />
      </div>

      {bulk.selectMode && (
        <Suspense fallback={null}>
          <TeamTasksBulkLayer bulk={bulk} members={members} projects={projects} />
        </Suspense>
      )}
    </>
  );
};

export default MyWorkSections;
