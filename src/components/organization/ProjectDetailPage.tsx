// ═══════════════════════════════════════════════════════════════════
// Page d'un projet d'entreprise — `/entreprise/projects?project=<id>` (M2)
//
// L'adresse est celle que la palette de commandes et le panneau de droite
// émettent déjà (`buildOrgLink('projects', { project })`) : le paramètre y
// RESTE, c'est l'adresse de la page, pas un déclencheur à consommer.
//
// Un en-tête qui répond aux questions qu'on pose à un projet (qui en répond,
// où il en est, quand il doit finir), puis quatre onglets : vue d'ensemble,
// tâches, planning, discussion.
// ═══════════════════════════════════════════════════════════════════

import { Suspense, useMemo, useState } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type {
  TeamProject, TeamProjectDependency, TeamProjectMember, TeamProjectTaskStats, TeamTask,
} from '@/modules/team-projects';
import { sortOpenTasks } from './team-projects.helpers';
import { progressFromStats, projectProgress } from './portfolio.helpers';
import ProjectDetailHeader from './ProjectDetailHeader';
import ProjectOverviewTab from './ProjectOverviewTab';
import ProjectTasksSection from './ProjectTasksSection';
import ProjectDetailTabs from './ProjectDetailTabs';
import { useProjectTab } from './project-tabs.helpers';
import { ProjectRolesDialog, ProjectAddDialog } from './ProjectPeopleDialogs';
import ProjectChat from './ProjectChat';
import { projectFunctionOf } from './project-function';
import { useVisibility } from './useVisibility';
import TeamTaskRow from './TeamTaskRow';
import { OrgBreadcrumb } from './OrgPagePrimitives';
import { isCheckinDue, projectFacts } from './project-attention.helpers';
import { TeamProjectsTimeline } from './team-projects.lazy';
import { useT } from '@/i18n/useT';

interface ProjectDetailPageProps {
  project: TeamProject;
  /** Tâches du projet (filtre assigné/statut déjà appliqué par l'onglet). */
  tasks: TeamTask[];
  /** Toutes les tâches du projet, pour l'avancement (non filtré). */
  allProjectTasks: TeamTask[];
  /** Avancement compté par le serveur (mig. 191) ; prioritaire sur `allProjectTasks`. */
  stats?: TeamProjectTaskStats;
  /** Membres de CE projet et leur rôle (mig. 190). */
  projectMembers: TeamProjectMember[];
  currentUserId?: string;
  /** Un admin n'est jamais restreint par un rôle de projet. */
  isAdmin: boolean;
  /** `task.create` dans l'organisation. */
  canCreateTask: boolean;
  members: OrgMember[];
  teams: OrgTeam[];
  dependencies: TeamProjectDependency[];
  projects: TeamProject[];
  categoryName?: string;
  canEdit: boolean;
  canArchive: boolean;
  canCreateProject: boolean;
  /** `project.edit` : équipes associées (mig. 164). */
  canManageAudience?: boolean;
  onBack: () => void;
  onOpenProject: (projectId: string) => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onAddTask: () => void;
  onStartSelect: () => void;
  onToggleComplete: (task: TeamTask) => void;
  onReassign: (task: TeamTask, assigneeIds: string[]) => void;
  onDelete: (task: TeamTask) => void;
  onOpenTask: (task: TeamTask) => void;
  selectable: boolean;
  selectedIds: Set<string>;
  onToggleSelect: (task: TeamTask) => void;
}

const ProjectDetailPage = ({
  project, tasks, allProjectTasks, stats, projectMembers, currentUserId, isAdmin, canCreateTask,
  members, teams, categoryName,
  canEdit, canManageAudience = false, canArchive, canCreateProject,
  onBack, onEdit, onDuplicate, onSaveTemplate, onArchive, onRestore, onAddTask, onStartSelect,
  onToggleComplete, onReassign, onDelete, onOpenTask, selectable, selectedIds, onToggleSelect,
}: ProjectDetailPageProps) => {
  const { t: ta } = useT('orgAdmin');
  const [rolesOpen, setRolesOpen] = useState(false);
  const [addMode, setAddMode] = useState<'person' | 'team' | null>(null);
  const { tab, setTab } = useProjectTab();
  /** `null` : pas de choix, le point s'ouvre seul quand il est attendu. */
  const [checkin, setCheckin] = useState<boolean | null>(null);
  const { people: viewers, teamIds: visibleTeamIds, directIds, memberships } = useVisibility({ orgId: project.orgId, teamIds: project.teamId ? [project.teamId] : [], projectId: project.id });
  // Équipes du projet (principale puis associées), puis « +x » : membres
  // directs du projet hors de ces équipes. La hiérarchie ne compte pas.
  const teamNames = visibleTeamIds.map((id) => teams.find((tm) => tm.id === id)?.name).filter(Boolean).join(', ');
  const inTeams = new Set(memberships.filter((m) => visibleTeamIds.includes(m.teamId)).map((m) => m.userId));
  const extraMembers = directIds.filter((id) => !inTeams.has(id)).length;
  const archived = !!project.archivedAt;
  // Rôle de projet (mig. 190) : le lecteur ne crée pas ; le contributeur crée
  // même sans `task.create`. Miroir de la policy et du trigger, pour ne pas
  // proposer un bouton que la base refuserait.
  const myRole = projectMembers.find((m) => m.userId === currentUserId)?.role;
  // Seuls les responsables (propriétaire, `lead`) et un admin changent les fonctions.
  const canManageRoles = !archived && (isAdmin || projectFunctionOf(currentUserId, project, projectMembers) === 'lead');
  const canAddTask = isAdmin || (myRole !== 'viewer' && (canCreateTask || myRole === 'lead' || myRole === 'contributor'));
  const openTasks = useMemo(() => sortOpenTasks(tasks.filter((x) => !x.completed)), [tasks]);
  const facts = projectFacts(project.id, allProjectTasks, stats);
  const canCheckin = canEdit && !archived;
  const invited = canCheckin && project.ownerId === currentUserId && isCheckinDue(project);
  const editingCheckin = canCheckin && (checkin ?? invited);
  const startCheckin = () => { setCheckin(true); setTab('overview'); };

  const row = (task: TeamTask) => (
    <TeamTaskRow
      key={task.id}
      task={task}
      members={members}
      selectable={selectable}
      selected={selectedIds.has(task.id)}
      onToggleSelect={onToggleSelect}
      onToggleComplete={onToggleComplete}
      onReassign={onReassign}
      onDelete={onDelete}
      onOpen={onOpenTask}
    />
  );

  return (
    <div className="space-y-4">
      <OrgBreadcrumb items={[{ label: ta('ui.crumbProjects'), onClick: onBack }, { label: project.name }]} />

      <ProjectDetailHeader
        project={project}
        members={members}
        teams={teams}
        projectMembers={projectMembers}
        currentUserId={currentUserId}
        categoryName={categoryName}
        progress={stats ? progressFromStats(stats) : projectProgress(project.id, allProjectTasks)}
        taskCount={allProjectTasks.length}
        canEdit={canEdit}
        canArchive={canArchive}
        canCreateProject={canCreateProject}
        canManageAudience={canManageAudience}
        onBack={onBack}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
        onSaveTemplate={onSaveTemplate}
        onArchive={onArchive}
        onRestore={onRestore}
        onCheckin={!canCheckin || (editingCheckin && tab === 'overview') ? undefined : startCheckin}
        onManageRoles={() => setRolesOpen(true)}
        onAddPeople={setAddMode}
        viewers={viewers}
        teamNames={teamNames}
        extraMembers={extraMembers}
      />

      <ProjectDetailTabs projectId={project.id} tab={tab} onChange={setTab} taskCount={tasks.length} />

      <div role="tabpanel" id="project-tabpanel" aria-labelledby={`project-tab-${tab}`} className="space-y-4">
        {tab === 'overview' && (
          <ProjectOverviewTab
            project={project}
            members={members}
            facts={facts}
            openTasks={openTasks}
            editing={editingCheckin}
            focusOnOpen={checkin === true}
            onClose={() => setCheckin(false)}
            invited={invited}
            renderRow={row}
          />
        )}

        {tab === 'tasks' && (
          <ProjectTasksSection
            projectId={project.id}
            tasks={tasks}
            openTasks={openTasks}
            selectable={selectable}
            onStartSelect={onStartSelect}
            onAddTask={!archived && canAddTask ? onAddTask : undefined}
            renderRow={row}
          />
        )}

        {tab === 'planning' && (
          <Suspense fallback={null}>
            <TeamProjectsTimeline
              projects={[project]}
              tasks={tasks}
              members={members}
              groupBy="project"
              onOpenTask={onOpenTask}
              selectable={selectable}
              selectedIds={selectedIds}
              onToggleSelect={onToggleSelect}
            />
          </Suspense>
        )}

        {tab === 'discussion' && (
          <ProjectChat
            project={project}
            projectMembers={projectMembers}
            members={members}
            currentUserId={currentUserId}
            readOnly={archived}
          />
        )}
      </div>

      <ProjectRolesDialog
        open={rolesOpen}
        onOpenChange={setRolesOpen}
        project={project}
        projectMembers={projectMembers}
        viewers={viewers}
        canManage={canManageRoles}
        currentUserId={currentUserId}
      />
      <ProjectAddDialog
        mode={addMode}
        onClose={() => setAddMode(null)}
        project={project}
        projectMembers={projectMembers}
        orgMembers={members}
        teams={teams}
      />
    </div>
  );
};

export default ProjectDetailPage;
