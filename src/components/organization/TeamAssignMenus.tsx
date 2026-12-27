import { projectColorHex } from './team-projects.helpers';
import { useState } from 'react';
import { FolderKanban, ClipboardList, Plus, ListChecks } from 'lucide-react';
import {
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';
import type { OrgTeam } from '@/modules/org-teams';
import { useMyOrgPermissions } from '@/modules/organizations';
import { useAuth } from '@/modules/auth/AuthContext';
import ConfirmProjectAudienceDialog from './ConfirmProjectAudienceDialog';
import { useProjectAccess } from './use-project-access';
import {
  useTeamTasks,
  useUpdateTeamProject,
  useUpdateTeamTask,
  type TeamProject,
} from '@/modules/team-projects';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

/** Éléments listés par sous-menu ; au-delà, la recherche prend le relais. */
const LIST_LIMIT = 30;

const itemClass = 'truncate';

const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <div className="px-1.5 pb-1.5">
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      // Le menu Radix capte les touches pour sa saisie semi-automatique.
      onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation(); }}
      placeholder={placeholder}
      aria-label={placeholder}
      className="w-full px-2.5 py-1.5 text-sm rounded-md border bg-[rgb(var(--color-surface))] border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
    />
  </div>
);

const matches = (name: string, q: string) => !q || name.toLowerCase().includes(q.trim().toLowerCase());

interface TeamAssignMenusProps {
  orgId: string;
  team: OrgTeam;
  /** Projets de l'organisation. */
  projects: TeamProject[];
  /** Le menu se ferme au clic : la confirmation vit chez l'appelant (`AssignProjectDialog`). */
  onAssignProject: (project: TeamProject) => void;
  onNewProject: () => void;
  onNewTask: () => void;
}

/**
 * Confirmation puis changement d'équipe : cela change QUI LIT le projet, comme
 * depuis sa fiche, et se confirme donc de la même façon.
 */
export const AssignProjectDialog = ({ orgId, team, project, orgMemberCount, onClose }: {
  orgId: string; team: OrgTeam; project: TeamProject; orgMemberCount: number; onClose: () => void;
}) => {
  const { t } = useT('org');
  const updateProject = useUpdateTeamProject(orgId);
  const assign = () => {
    const previous = project.teamId ?? null;
    void updateProject.mutateAsync({ projectId: project.id, input: { teamId: team.id } }).then(
      () => showUndoToast(t('team.menu.projectAssigned', { team: team.name }), () =>
        updateProject.mutate({ projectId: project.id, input: { teamId: previous } })),
      () => undefined, // déjà dit par le toast de la mutation
    );
    onClose();
  };
  return (
    <ConfirmProjectAudienceDialog
      projectName={project.name}
      targetTeamName={team.name}
      orgMemberCount={orgMemberCount}
      onConfirm={assign}
      onCancel={onClose}
    />
  );
};

/**
 * « Assigner un projet » et « Assigner une tâche » d'une carte d'équipe :
 * chacun propose un élément EXISTANT ou d'en créer un (le menu
 * ouvrait directement la création).
 *
 * Projet existant : l'équipe devient son équipe principale (`teamId`).
 * Tâche existante : elle est déplacée dans un projet de l'équipe.
 */
const TeamAssignMenus = ({ orgId, team, projects, onAssignProject, onNewProject, onNewTask }: TeamAssignMenusProps) => {
  const { t } = useT('org');
  const [projectQuery, setProjectQuery] = useState('');
  const [taskQuery, setTaskQuery] = useState('');
  const { data: tasks = [], isLoading: loadingTasks } = useTeamTasks(orgId, undefined, { background: true });
  const updateTask = useUpdateTeamTask(orgId);
  const { user } = useAuth();
  const { can } = useMyOrgPermissions(orgId);
  const { isLeadOf } = useProjectAccess(orgId, user?.id);
  /** Miroir de `team_projects_update` (mig. 190) : ne proposer que ce que la base acceptera. */
  const canEditProject = (p: TeamProject) => can['project.edit'] || (!!user && p.ownerId === user.id) || isLeadOf(p);

  const open = projects.filter((p) => !p.archivedAt);
  const own = open.filter((p) => p.teamId === team.id);
  const ownIds = new Set(own.map((p) => p.id));
  const otherProjects = open.filter((p) => p.teamId !== team.id && canEditProject(p) && matches(p.name, projectQuery));
  const otherTasks = tasks.filter((x) => !x.completed && !ownIds.has(x.projectId) && matches(x.name, taskQuery));

  const moveTask = (taskId: string, fromProjectId: string, to: TeamProject) =>
    updateTask.mutate({ taskId, input: { projectId: to.id } }, {
      onSuccess: () => showUndoToast(t('team.menu.taskAssigned', { project: to.name }), () =>
        updateTask.mutate({ taskId, input: { projectId: fromProjectId } })),
    });

  /** La liste est coupée : le dire, la recherche trouve le reste. */
  const more = (total: number) => total > LIST_LIMIT && empty(t('team.menu.more', { shown: LIST_LIMIT, total }));
  const empty = (label: string) => (
    <p className="px-2 py-3 text-xs text-center text-[rgb(var(--color-text-muted))]">{label}</p>
  );

  return (
    <>
      <DropdownMenuSub onOpenChange={(o) => { if (!o) setProjectQuery(''); }}>
        <DropdownMenuSubTrigger>
          <FolderKanban size={14} aria-hidden="true" /> {t('team.menu.assignProject')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-60">
          <DropdownMenuItem onClick={onNewProject}>
            <Plus size={14} aria-hidden="true" /> {t('team.menu.newProject')}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ListChecks size={14} aria-hidden="true" /> {t('team.menu.existingProject')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-60 max-h-72 overflow-y-auto">
              <SearchBox value={projectQuery} onChange={setProjectQuery} placeholder={t('team.menu.searchProject')} />
              {otherProjects.length === 0 && empty(t('team.menu.noProjectToAssign'))}
              {otherProjects.slice(0, LIST_LIMIT).map((p) => (
                <DropdownMenuItem key={p.id} onClick={() => onAssignProject(p)}>
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: projectColorHex(p.color) }} aria-hidden="true" />
                  <span className={itemClass}>{p.name}</span>
                </DropdownMenuItem>
              ))}
              {more(otherProjects.length)}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <DropdownMenuSub onOpenChange={(o) => { if (!o) setTaskQuery(''); }}>
        <DropdownMenuSubTrigger>
          <ClipboardList size={14} aria-hidden="true" /> {t('team.menu.assignTask')}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-60">
          <DropdownMenuItem onClick={onNewTask}>
            <Plus size={14} aria-hidden="true" /> {t('team.menu.newTask')}
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ListChecks size={14} aria-hidden="true" /> {t('team.menu.existingTask')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="w-64 max-h-72 overflow-y-auto">
              {own.length === 0 ? (
                empty(t('team.menu.needProject'))
              ) : (
                <>
                  <SearchBox value={taskQuery} onChange={setTaskQuery} placeholder={t('assign.searchPlaceholder')} />
                  {!loadingTasks && otherTasks.length === 0 && empty(t('team.menu.noTaskToAssign'))}
                  {/* Un clic choisit la tâche : elle rejoint le premier projet de l'équipe,
                      sans panneau de choix de projet par-dessus. */}
                  {otherTasks.slice(0, LIST_LIMIT).map((task) => (
                    <DropdownMenuItem key={task.id} onClick={() => moveTask(task.id, task.projectId, own[0])}>
                      <span className={itemClass}>{task.name}</span>
                    </DropdownMenuItem>
                  ))}
                  {more(otherTasks.length)}
                </>
              )}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    </>
  );
};

export default TeamAssignMenus;
