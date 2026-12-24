import { Suspense } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import { useCreateTeamTask, useUpdateTeamTask, type TeamProject } from '@/modules/team-projects';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { AssignProjectDialog } from './TeamAssignMenus';
import { teamProjectsOf } from './team-page.helpers';

const TeamTaskModal = lazyWithRetry(() => import('./TeamTaskModal'));

interface TeamMenuDialogsProps {
  orgId: string;
  members: OrgMember[];
  projects: TeamProject[];
  isAdmin: boolean;
  /** « Nouvelle tâche » d'une carte d'équipe. */
  taskForTeam: OrgTeam | null;
  onCloseTask: () => void;
  /** « Assigner un projet existant », à confirmer. */
  projectForTeam: { team: OrgTeam; project: TeamProject } | null;
  onCloseProject: () => void;
}

/** Les fenêtres ouvertes par le menu d'une équipe : lui se ferme au clic. */
const TeamMenuDialogs = ({
  orgId, members, projects, isAdmin, taskForTeam, onCloseTask, projectForTeam, onCloseProject,
}: TeamMenuDialogsProps) => {
  const createTask = useCreateTeamTask(orgId);
  const updateTask = useUpdateTeamTask(orgId);
  return (
    <>
      {projectForTeam && (
        <AssignProjectDialog orgId={orgId} {...projectForTeam} orgMemberCount={members.length} onClose={onCloseProject} />
      )}
      {taskForTeam && (
        <Suspense fallback={null}>
          <TeamTaskModal
            isCreating
            projects={teamProjectsOf(taskForTeam, projects).filter((p) => !p.archivedAt)}
            members={members}
            onCreate={(input) => createTask.mutateAsync(input)}
            onUpdate={(taskId, input) => updateTask.mutateAsync({ taskId, input })}
            onClose={onCloseTask}
            canEditDependencies={isAdmin}
          />
        </Suspense>
      )}
    </>
  );
};

export default TeamMenuDialogs;
