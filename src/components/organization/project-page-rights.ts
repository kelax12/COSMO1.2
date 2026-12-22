import type { TeamProject, TeamProjectMember } from '@/modules/team-projects';
import { projectFunctionOf } from './project-function';
import { isCheckinDue } from './project-attention.helpers';

/**
 * Ce que la page d'un projet propose. Miroir de la policy et du trigger de rôle
 * de projet (mig. 190), pour ne pas offrir un bouton que la base refuserait.
 */
export function projectPageRights({ project, projectMembers, currentUserId, isAdmin, canEdit, canCreateTask }: {
  project: TeamProject;
  projectMembers: TeamProjectMember[];
  currentUserId?: string;
  isAdmin: boolean;
  canEdit: boolean;
  canCreateTask: boolean;
}) {
  const archived = !!project.archivedAt;
  // Le lecteur ne crée pas ; le contributeur crée même sans `task.create`.
  const myRole = projectMembers.find((m) => m.userId === currentUserId)?.role;
  const canCheckin = canEdit && !archived;
  return {
    archived,
    // Seuls les responsables (propriétaire, `lead`) et un admin changent les fonctions.
    canManageRoles: !archived && (isAdmin || projectFunctionOf(currentUserId, project, projectMembers) === 'lead'),
    canAddTask: !archived && (isAdmin || (myRole !== 'viewer' && (canCreateTask || myRole === 'lead' || myRole === 'contributor'))),
    canCheckin,
    invited: canCheckin && project.ownerId === currentUserId && isCheckinDue(project),
  };
}
