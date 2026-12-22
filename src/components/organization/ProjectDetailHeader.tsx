// En-tête de la fiche projet : identité, actions, responsable, dates, avancement.

import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject, TeamProjectMember } from '@/modules/team-projects';
import { projectColor } from './team-projects.helpers';
import type { ProjectProgress } from './portfolio.helpers';
import ProjectAudienceActions from './ProjectAudienceActions';
import ProjectHeaderPeople from './ProjectHeaderPeople';
import ProjectHeaderBadges from './ProjectHeaderBadges';
import ProjectHeaderActions from './ProjectHeaderActions';
import ProjectHeaderFacts from './ProjectHeaderFacts';

interface ProjectDetailHeaderProps {
  project: TeamProject;
  members: OrgMember[];
  teams: OrgTeam[];
  projectMembers: TeamProjectMember[];
  currentUserId?: string;
  categoryName?: string;
  progress: ProjectProgress;
  taskCount: number;
  canEdit: boolean;
  canArchive: boolean;
  canCreateProject: boolean;
  /** `project.edit` : responsable et équipes du projet. */
  canManageAudience: boolean;
  /** Personnes qui voient le projet. */
  viewers: OrgMember[];
  teamNames: string;
  extraMembers: number;
  onBack: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onSaveTemplate: () => void;
  onArchive: () => void;
  onRestore: () => void;
  onCheckin?: () => void;
  onManageRoles: () => void;
  onAddPeople: (mode: 'person' | 'team') => void;
}

const ProjectDetailHeader = ({
  project, members, teams, projectMembers, currentUserId, categoryName, progress, taskCount,
  canEdit, canArchive, canCreateProject, canManageAudience, viewers, teamNames, extraMembers,
  onBack, onEdit, onDuplicate, onSaveTemplate, onArchive, onRestore, onCheckin, onManageRoles, onAddPeople,
}: ProjectDetailHeaderProps) => {
  const color = projectColor(project.color);
  const archived = !!project.archivedAt;

  return (
    <header className={`rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5 ${archived ? 'opacity-80' : ''}`}>
      <div className="flex items-start gap-3 flex-wrap">
        <span className={`mt-2.5 w-3.5 h-3.5 rounded-full shrink-0 ${color.dot}`} aria-hidden="true" />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap">
            <h2 className="text-2xl font-bold tracking-tight text-[rgb(var(--color-text-primary))] break-words">{project.name}</h2>
              <ProjectHeaderPeople viewers={viewers} canAdd={canEdit && !archived} onManageRoles={onManageRoles} onAddPeople={onAddPeople} />
          </div>
            <ProjectHeaderBadges
              project={project}
              projectMembers={projectMembers}
              currentUserId={currentUserId}
              categoryName={categoryName}
              teamNames={teamNames}
              extraMembers={extraMembers}
              canEdit={canEdit}
            />
        </div>
          <ProjectHeaderActions
            project={project}
            canEdit={canEdit}
            canArchive={canArchive}
            canCreateProject={canCreateProject}
            onEdit={onEdit}
            onDuplicate={onDuplicate}
            onSaveTemplate={onSaveTemplate}
            onArchive={onArchive}
            onRestore={onRestore}
            onCheckin={onCheckin}
          />
      </div>

      <ProjectAudienceActions
        project={project}
        teams={teams}
        canManageTeams={canEdit}
        canPurge={canArchive}
        taskCount={taskCount}
        onPurged={onBack}
      />

        <ProjectHeaderFacts project={project} members={members} progress={progress} canEdit={canEdit} canManageAudience={canManageAudience} />
    </header>
  );
};

export default ProjectDetailHeader;
