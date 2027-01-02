// Les dépendances d'une tâche : une ligne sur la fiche, et une pop-up qui montre
// les deux sens côte à côte. Partagé par la création (brouillon) et la modification.
import { useState, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import TaskPopup from '@/components/organization/TaskPopup';
import type { DependencyDirection } from '@/lib/dependency-graph';
import type { Task } from '@/modules/tasks';
import { useT } from '@/i18n/useT';

interface TaskDependenciesFieldProps {
  blockedBy: Task[];
  blocks: Task[];
  /** Lecture seule : on regarde, on ne relie rien. */
  locked?: boolean;
  onAdd: (direction: DependencyDirection) => void;
  onRemove: (task: Task, direction: DependencyDirection) => void;
  /** Le sélecteur de tâche, posé par-dessus la pop-up. */
  children?: ReactNode;
}

const SIDES = {
  blockedBy: { label: 'dependencies.blockedBy', empty: 'dependencies.none', add: 'dependencies.addBlocker' },
  blocks: { label: 'dependencies.blocks', empty: 'dependencies.noBlocked', add: 'dependencies.addBlocked' },
} as const;

const TaskDependenciesField = ({ blockedBy, blocks, locked = false, onAdd, onRemove, children }: TaskDependenciesFieldProps) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const [open, setOpen] = useState(false);
  const total = blockedBy.length + blocks.length;
  if (locked && total === 0) return null;

  const side = (direction: DependencyDirection, items: Task[]) => {
    const { label, empty, add } = SIDES[direction];
    return (
      <section aria-label={t(label)} className="flex min-w-0 flex-col rounded-2xl bg-[rgb(var(--color-background))] p-3">
        <h3 className="flex items-center gap-2.5 px-1 pt-1 text-sm font-semibold text-[rgb(var(--color-text-primary))]">
          <span className="flex-1">{t(label)}</span>
          <span className="tabular-nums text-[rgb(var(--color-text-muted))]">{items.length}</span>
        </h3>
        {items.length === 0 ? (
          <p className="flex-1 px-1 py-4 text-sm text-[rgb(var(--color-text-muted))]">{t(empty)}</p>
        ) : (
          <ul className="mt-3 flex-1 space-y-1.5">
            {items.map((x) => (
              <li key={x.id} className="flex min-h-11 items-center gap-1 rounded-xl bg-[rgb(var(--color-surface))] pl-3 pr-1 shadow-sm">
                <span className={`min-w-0 flex-1 break-words py-2 text-sm ${x.completed ? 'text-[rgb(var(--color-text-muted))] line-through' : 'text-[rgb(var(--color-text-primary))]'}`}>{x.name}</span>
                {!locked && (
                  <button type="button" onClick={() => onRemove(x, direction)} aria-label={`${t('dependencies.remove')} : ${x.name}`} className="flex size-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:text-red-500 md:size-9">
                    <X size={15} aria-hidden="true" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!locked && (
          <button type="button" onClick={() => onAdd(direction)} aria-label={t(add)} className="mt-2 flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-sm font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-10">
            <Plus size={15} aria-hidden="true" /> {tCommon('actions.add')}
          </button>
        )}
      </section>
    );
  };

  return (
    <section aria-label={t('dependencies.title')}>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">
          {total > 0 ? t('dependencies.titleCount', { count: total }) : t('dependencies.title')}
        </h3>
        <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-label font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-9">
          {locked ? t('dependencies.view') : <><Plus size={14} aria-hidden="true" /> {tCommon('actions.add')}</>}
        </button>
      </div>
      {open && (
        <TaskPopup title={t('dependencies.title')} onClose={() => setOpen(false)} size="wide">
          <div className="grid gap-3 pb-1 pt-1 sm:min-h-56 sm:grid-cols-2">
            {side('blockedBy', blockedBy)}
            {side('blocks', blocks)}
          </div>
        </TaskPopup>
      )}
      {children}
    </section>
  );
};

export default TaskDependenciesField;
