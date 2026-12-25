// Un sens du graphe (« Bloquée par », « Bloque ») sur une ligne de la fiche.
import { Plus, X } from 'lucide-react';
import TaskDetailRow from '@/components/organization/TaskDetailRow';
import type { Task } from '@/modules/tasks';
import { useT } from '@/i18n/useT';

interface TaskDependencyLineProps {
  label: string;
  /** Nom complet du bouton « Ajouter » : deux lignes en portent un. */
  addLabel: string;
  items: Task[];
  locked: boolean;
  onAdd: () => void;
  onRemove: (task: Task) => void;
}

const TaskDependencyLine = ({ label, addLabel, items, locked, onAdd, onRemove }: TaskDependencyLineProps) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  if (locked && items.length === 0) return null;
  return (
    <section aria-label={label}>
      <TaskDetailRow label={label}>
        {items.map((x) => (
          <span key={x.id} className="inline-flex min-h-11 min-w-0 max-w-full items-center md:min-h-9">
            <span className={`truncate text-sm font-medium ${x.completed ? 'text-[rgb(var(--color-text-muted))] line-through' : 'text-[rgb(var(--color-text-primary))]'}`}>{x.name}</span>
            {!locked && (
              <button
                type="button"
                onClick={() => onRemove(x)}
                aria-label={`${t('dependencies.remove')} : ${x.name}`}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[rgb(var(--color-text-muted))] hover:text-red-500 md:h-7 md:w-7"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </span>
        ))}
        {!locked && (
          <button type="button" onClick={onAdd} aria-label={addLabel} className="inline-flex min-h-11 items-center gap-1 text-label font-semibold text-[rgb(var(--color-accent))] hover:underline md:min-h-9">
            <Plus size={14} aria-hidden="true" /> {tCommon('actions.add')}
          </button>
        )}
      </TaskDetailRow>
    </section>
  );
};

export default TaskDependencyLine;
