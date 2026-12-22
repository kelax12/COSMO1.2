// Statut, santé, retard, rôle, équipes et catégorie d'un projet.

import { useState } from 'react';
import { UsersRound, Check } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useUpdateTeamProject, type TeamProject, type TeamProjectMember } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { PROJECT_STATUS_META, PROJECT_STATUSES, isProjectLate } from './portfolio.helpers';
import { ProjectHealthBadge } from './ProjectHealthSection';
import { projectFunctionOf } from './project-function';

interface ProjectHeaderBadgesProps {
  project: TeamProject;
  projectMembers: TeamProjectMember[];
  currentUserId?: string;
  categoryName?: string;
  teamNames: string;
  extraMembers: number;
  canEdit: boolean;
}

const ProjectHeaderBadges = ({
  project, projectMembers, currentUserId, categoryName, teamNames, extraMembers, canEdit,
}: ProjectHeaderBadgesProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  const [statusOpen, setStatusOpen] = useState(false);
  const updateProject = useUpdateTeamProject(project.orgId);
  const status = project.status ?? 'active';
  const archived = !!project.archivedAt;
  const late = isProjectLate(project);
  const myRole = projectMembers.find((m) => m.userId === currentUserId)?.role;

  return (
    <div className="mt-2 flex items-center gap-2 flex-wrap text-sm">
      {/* En cours ET en retard : « En retard » remplace le statut. */}
      {!(late && status === 'active') && (
        canEdit && !archived ? (
          <Popover open={statusOpen} onOpenChange={setStatusOpen}>
            <PopoverTrigger
              aria-label={pf('statusChange', { status: pf(`status.${status}`) })}
              className={`font-semibold px-2.5 py-1 rounded-full hover:ring-2 hover:ring-[rgb(var(--color-border))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] ${PROJECT_STATUS_META[status].soft}`}
            >
              {pf(`status.${status}`)}
            </PopoverTrigger>
            <PopoverContent align="start" className="w-48 p-1">
              {PROJECT_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusOpen(false);
                    if (st !== status) updateProject.mutate({ projectId: project.id, input: { status: st } });
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
                >
                  <span className={`w-2 h-2 rounded-full ${PROJECT_STATUS_META[st].dot}`} aria-hidden="true" />
                  <span className="flex-1 text-left">{pf(`status.${st}`)}</span>
                  {st === status && <Check size={14} aria-hidden="true" />}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        ) : (
          <span className={`font-semibold px-2.5 py-1 rounded-full ${PROJECT_STATUS_META[status].soft}`}>
            {pf(`status.${status}`)}
          </span>
        )
      )}
      <ProjectHealthBadge health={project.health} />
      {late && <span className="font-bold px-2.5 py-1 rounded-full bg-red-500/10 text-red-500">{pf('late')}</span>}
      {myRole && (
        <span className="font-semibold px-2.5 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
          {pf('members.yourRole', { role: pf(`members.role.${projectFunctionOf(currentUserId, project, projectMembers)}`) })}
        </span>
      )}
      {archived && <span className="font-semibold px-2.5 py-1 rounded-full bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-muted))]">{t('project.archivedBadge')}</span>}
      <span className="inline-flex items-center gap-1 text-[rgb(var(--color-text-secondary))]">
        <UsersRound size={15} aria-hidden="true" />
        {teamNames || t('project.wholeOrg')}
        {extraMembers > 0 && (
          <span className="font-semibold tabular-nums" title={pf('members.extraHint', { count: extraMembers })}>+{extraMembers}</span>
        )}
      </span>
      {categoryName && <span className="text-[rgb(var(--color-text-secondary))]">· {categoryName}</span>}
    </div>
  );
};

export default ProjectHeaderBadges;
