// Tâches d'un projet : ouvertes, terminées repliées, ajout.

import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Plus } from 'lucide-react';
import type { TeamTask } from '@/modules/team-projects';
import { sortCompletedTasks } from './team-projects.helpers';
import { useT } from '@/i18n/useT';

interface ProjectTasksSectionProps {
  projectId: string;
  tasks: TeamTask[];
  openTasks: TeamTask[];
  selectable: boolean;
  onStartSelect: () => void;
  /** Absent : pas le droit d'ajouter. */
  onAddTask?: () => void;
  renderRow: (task: TeamTask) => ReactNode;
}

const ProjectTasksSection = ({
  projectId, tasks, openTasks, selectable, onStartSelect, onAddTask, renderRow,
}: ProjectTasksSectionProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  const [showCompleted, setShowCompleted] = useState(false);
  const completedTasks = useMemo(() => sortCompletedTasks(tasks.filter((x) => x.completed)), [tasks]);

  return (
    <section aria-labelledby={`tasks-${projectId}`} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-2">
      <div className="flex items-center justify-between gap-2 px-2 py-1.5">
        <h3 id={`tasks-${projectId}`} className="text-sm font-bold text-[rgb(var(--color-text-primary))]">
          {pf('tasksTitle')} <span className="font-normal text-[rgb(var(--color-text-muted))]">({tasks.length})</span>
        </h3>
        {tasks.length > 0 && !selectable && (
          <button type="button" onClick={onStartSelect} className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline">
            {pf('actions.selectTasks')}
          </button>
        )}
      </div>
      {/* Trait léger entre les tâches. */}
      <div className="divide-y divide-[rgb(var(--color-border))]/60">{openTasks.map(renderRow)}</div>
      {tasks.length === 0 && <p className="px-3 py-3 text-xs text-[rgb(var(--color-text-muted))]">{t('projects.noTask')}</p>}
      {completedTasks.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            aria-expanded={showCompleted}
            className="w-full flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]"
          >
            {showCompleted ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
            {t('project.completed', { count: completedTasks.length })}
          </button>
          {showCompleted && <div className="divide-y divide-[rgb(var(--color-border))]/60">{completedTasks.map(renderRow)}</div>}
        </div>
      )}
      {onAddTask && (
        <button
          type="button"
          onClick={onAddTask}
          className="w-full flex items-center gap-1.5 px-3 py-2 text-sm text-[rgb(var(--color-text-muted))] hover:text-indigo-500 transition-colors"
        >
          <Plus size={15} aria-hidden="true" /> {t('project.addTask')}
        </button>
      )}
    </section>
  );
};

export default ProjectTasksSection;
