// Une ligne du portefeuille, et ce qui se déplie dessous.

import { format, parseISO } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import { useUpdateTeamProject, type TeamProject, type TeamProjectTaskStats, type TeamTask } from '@/modules/team-projects';
import { projectColor } from './team-projects.helpers';
import type { ProjectProgress } from './portfolio.helpers';
import ProjectCheckin from './ProjectCheckin';
import ProjectFieldChoices, { type ProjectField } from './ProjectFieldChoices';
import ProjectRowMenu, { type PortfolioRowActions } from './ProjectRowMenu';
import { ProjectRowEnd, ProjectRowHealth, ProjectRowName, ProjectRowOwner } from './ProjectRowCells';
import { isCheckinDue, projectFacts } from './project-attention.helpers';
import { useT } from '@/i18n/useT';

export type RowPanel = 'checkin' | ProjectField;

interface ProjectPortfolioRowProps {
  project: TeamProject;
  tasks: TeamTask[];
  stats?: TeamProjectTaskStats;
  progress: ProjectProgress;
  owner?: OrgMember;
  team?: OrgTeam;
  blockers: TeamProject[];
  members: OrgMember[];
  currentUserId?: string;
  rowActions?: PortfolioRowActions;
  onOpenProject: (projectId: string) => void;
  selectMode: boolean;
  selected: boolean;
  onToggle: (projectId: string) => void;
  unfolded: RowPanel | null;
  onUnfold: (panel: RowPanel | null) => void;
}

const ProjectPortfolioRow = ({
  project, tasks, stats, progress, owner, team, blockers, members, currentUserId, rowActions,
  onOpenProject, selectMode, selected, onToggle, unfolded, onUnfold,
}: ProjectPortfolioRowProps) => {
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const { t: pf } = useT('portfolio');
  const updateProject = useUpdateTeamProject(project.orgId);
  const shortDate = (d: string) => format(parseISO(d), 'd MMM', { locale: getDateLocale() });
  const unfold = (panel: RowPanel) => onUnfold(unfolded === panel ? null : panel);
  const status = project.status ?? 'active';
  const facts = projectFacts(project.id, tasks, stats);
  const canEdit = !!rowActions?.canEdit(project) && !project.archivedAt;
  const canOwner = !!rowActions?.canChangeOwner && !project.archivedAt;
  const invited = !!currentUserId && project.ownerId === currentUserId && isCheckinDue(project);

  return (
    <>
    <tr className="border-b last:border-b-0 border-[rgb(var(--color-border))] hover:bg-[rgb(var(--color-hover))]/60 transition-colors align-top">
      {selectMode && (
        <td className="px-2 py-2.5">
          <input
            type="checkbox"
            checked={selected}
            onChange={() => onToggle(project.id)}
            aria-label={ta('bulk.selectProject', { name: project.name })}
            className="w-4 h-4 accent-[rgb(var(--color-accent))]"
          />
        </td>
      )}
      <ProjectRowName project={project} team={team} blockers={blockers} invited={invited} onOpenProject={onOpenProject} />
      <td className="px-2 py-2.5">
        <ProjectRowHealth project={project} canEdit={canEdit} open={unfolded === 'checkin'} onToggle={() => unfold('checkin')} />
      </td>
      <td className="px-2 py-2.5 tabular-nums">
        <span className={facts.overdue > 0 ? 'font-bold text-red-600 dark:text-red-400' : 'text-[rgb(var(--color-text-muted))]'}>
          {facts.overdue}
        </span>
      </td>
      <td className="px-2 py-2.5 hidden md:table-cell text-xs text-[rgb(var(--color-text-secondary))] max-w-[160px]">
        {facts.next ? (
          <>
            {facts.next.name && <span className="block truncate" title={facts.next.name}>{facts.next.name}</span>}
            <span className="block text-[rgb(var(--color-text-muted))]">{shortDate(facts.next.date)}</span>
          </>
        ) : <span className="text-[rgb(var(--color-text-muted))]">{pf('attention.none')}</span>}
      </td>
      <ProjectRowEnd project={project} canEdit={canEdit} open={unfolded === 'due'} onToggle={() => unfold('due')} />
      <ProjectRowOwner project={project} owner={owner} canSet={canOwner} open={unfolded === 'owner'} onToggle={() => unfold('owner')} />
      <td className="px-2 py-2.5 hidden xl:table-cell">
        <span className="flex items-center gap-2" title={t('project.doneRatio', { done: progress.done, total: progress.total, percent: progress.percent })}>
          <span className="hidden 2xl:block w-16 h-1.5 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden" aria-hidden="true">
            <span className={`block h-full rounded-full ${projectColor(project.color).dot}`} style={{ width: `${progress.percent}%` }} />
          </span>
          <span className="text-xs tabular-nums text-[rgb(var(--color-text-muted))]">{progress.percent} %</span>
        </span>
      </td>
      <td className="px-2 py-2.5 text-right">
        <ProjectRowMenu project={project} rowActions={rowActions} onOpenProject={onOpenProject} />
      </td>
    </tr>
    {unfolded && (
      <tr className="border-b last:border-b-0 border-[rgb(var(--color-border))]">
        <td colSpan={selectMode ? 9 : 8} className="px-3 py-3 bg-[rgb(var(--color-hover))]/40">
          <div className="max-w-xl">
            {unfolded === 'checkin' ? (
              <ProjectCheckin
                project={project}
                facts={facts}
                onClose={() => onUnfold(null)}
                onMarkDone={status === 'done' ? undefined : () => updateProject.mutate({ projectId: project.id, input: { status: 'done' } })}
              />
            ) : (
              <ProjectFieldChoices project={project} field={unfolded} members={members} onClose={() => onUnfold(null)} />
            )}
          </div>
        </td>
      </tr>
    )}
    </>
  );
};

export default ProjectPortfolioRow;
