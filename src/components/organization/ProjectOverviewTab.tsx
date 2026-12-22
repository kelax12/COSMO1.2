// Vue d'ensemble d'un projet : santé et point de la semaine, retards, échéances.

import type { ReactNode } from 'react';
import { format } from 'date-fns';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import ProjectHealthSection from './ProjectHealthSection';
import type { ProjectFacts } from './project-attention.helpers';
import { useT } from '@/i18n/useT';
import TeamLinks from '@/components/team-attachments/TeamLinks';

interface ProjectOverviewTabProps {
  project: TeamProject;
  members: OrgMember[];
  facts: ProjectFacts;
  openTasks: TeamTask[];
  editing: boolean;
  focusOnOpen: boolean;
  onClose: () => void;
  invited: boolean;
  renderRow: (task: TeamTask) => ReactNode;
}

const ProjectOverviewTab = ({
  project, members, facts, openTasks, editing, focusOnOpen, onClose, invited, renderRow,
}: ProjectOverviewTabProps) => {
  const { t: pf } = useT('portfolio');
  const today = format(new Date(), 'yyyy-MM-dd');
  const late = openTasks.filter((x) => !!x.deadline && x.deadline < today);
  const next = openTasks
    .filter((x) => !!x.deadline && x.deadline >= today)
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))
    .slice(0, 5);
  const lists = [['attention.lateTasks', late], ['attention.nextTasks', next]] as const;

  return (
    <>
      <ProjectHealthSection project={project} members={members} facts={facts} editing={editing} focusOnOpen={focusOnOpen} onClose={onClose} invited={invited} />
      {lists.map(([key, list]) => (
        <section key={key} aria-label={pf(key)} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2">
          <h3 className="px-2 py-1.5 text-sm font-bold text-[rgb(var(--color-text-primary))]">
            {pf(key)} <span className="font-normal text-[rgb(var(--color-text-muted))]">({list.length})</span>
          </h3>
          {list.length > 0
            ? <div className="divide-y divide-[rgb(var(--color-border))]/60">{list.map(renderRow)}</div>
            : <p className="px-2 pb-2 text-xs text-[rgb(var(--color-text-muted))]">{pf('attention.none')}</p>}
        </section>
      ))}
      <TeamLinks orgId={project.orgId} projectId={project.id} />
      {project.description && (
        <p className="whitespace-pre-line text-sm text-[rgb(var(--color-text-secondary))] px-1">{project.description}</p>
      )}
    </>
  );
};

export default ProjectOverviewTab;
