// Vue d'ensemble d'un projet : santé, retards, échéances.

import type { ReactNode } from 'react';
import { format } from 'date-fns';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { dayGroupLabel } from './task-group-labels';
import ProjectHealthSection from './ProjectHealthSection';
import { useT } from '@/i18n/useT';
import TeamLinks from '@/components/team-attachments/TeamLinks';

interface ProjectOverviewTabProps {
  project: TeamProject;
  openTasks: TeamTask[];
  editing: boolean;
  onEdit?: () => void;
  onClose: () => void;
  renderRow: (task: TeamTask) => ReactNode;
}

const ProjectOverviewTab = ({
  project, openTasks, editing, onEdit, onClose, renderRow,
}: ProjectOverviewTabProps) => {
  const { t: pf } = useT('portfolio');
  const today = format(new Date(), 'yyyy-MM-dd');
  const late = openTasks.filter((x) => !!x.deadline && x.deadline < today);
  const next = openTasks
    .filter((x) => !!x.deadline && x.deadline >= today)
    .sort((a, b) => (a.deadline ?? '').localeCompare(b.deadline ?? ''))
    .slice(0, 5);
  // Retards d'abord, puis un groupe par jour. Rien de daté : on le dit.
  const groups: { key: string; label: string; sub?: string; danger?: boolean; tasks: TeamTask[] }[] = [];
  if (late.length > 0) groups.push({ key: 'late', label: pf('attention.lateTasks'), sub: String(late.length), danger: true, tasks: late });
  for (const day of new Set(next.map((x) => (x.deadline ?? '').slice(0, 10)))) {
    groups.push({ key: day, ...dayGroupLabel(day, today), tasks: next.filter((x) => x.deadline?.startsWith(day)) });
  }
  if (next.length === 0) groups.push({ key: 'next', label: pf('attention.nextTasks'), tasks: [] });

  return (
    <>
      <ProjectHealthSection project={project} editing={editing} onEdit={onEdit} onClose={onClose} />
      <TeamLinks orgId={project.orgId} projectId={project.id} />
      {groups.map((g) => (
        <section key={g.key} aria-label={g.label} className="grid md:grid-cols-[132px_minmax(0,1fr)] gap-x-3 gap-y-2">
          <h3 className={`md:pt-2 text-lg font-bold leading-6 ${g.danger ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-primary))]'}`}>
            {g.label}
            {g.sub && <span className="block max-md:inline max-md:ml-2 text-label font-normal text-[rgb(var(--color-text-muted))]">{g.sub}</span>}
          </h3>
          <div className="min-w-0 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2">
            {g.tasks.length > 0
              ? <div className="divide-y divide-[rgb(var(--color-border-muted))]">{g.tasks.map(renderRow)}</div>
              : <p className="px-2 py-1.5 text-sm text-[rgb(var(--color-text-muted))]">{pf('attention.none')}</p>}
          </div>
        </section>
      ))}
    </>
  );
};

export default ProjectOverviewTab;
