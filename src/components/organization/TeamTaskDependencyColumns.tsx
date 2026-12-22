import { Plus, X } from 'lucide-react';
import type { TeamTask } from '@/modules/team-projects';
import type { DependencyDirection } from '@/lib/dependency-graph';
import TaskDetailRow from './TaskDetailRow';
import { useT } from '@/i18n/useT';

interface TeamTaskDependencyColumnsProps {
  blockedBy: TeamTask[];
  blocks: TeamTask[];
  /** Seul un gestionnaire modifie le graphe : sans lui, ni « + » ni croix. */
  canEdit: boolean;
  onAdd: (direction: DependencyDirection) => void;
  onRemove: (item: TeamTask, direction: DependencyDirection) => void;
}

/**
 * Dépendances en deux lignes : d'abord ce qui
 * bloque la tâche (« puis-je commencer ? »), puis ce qu'elle bloque
 * (« qui je retarde si je glisse ? »). Chaque ligne a son propre « + »,
 * qui ouvre le sélecteur déjà orienté dans le bon sens.
 *
 * Composant PRÉSENTATIONNEL : la fiche enregistrée (`TeamTaskDependenciesSection`)
 * et le brouillon de création (`DraftDependenciesEditor`) le partagent.
 */
const TeamTaskDependencyColumns = ({ blockedBy, blocks, canEdit, onAdd, onRemove }: TeamTaskDependencyColumnsProps) => {
  const { t } = useT('org');

  const row = (direction: DependencyDirection, items: TeamTask[]) => {
    const label = direction === 'blockedBy' ? t('projects.blockedBy') : t('projects.blocks');
    return (
      <section aria-label={label}>
        <TaskDetailRow label={label}>
          {items.map((item) => (
            <span key={item.id} className="inline-flex min-w-0 max-w-full items-center">
              <span className={`truncate text-sm font-medium ${item.completed ? 'line-through text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]'}`}>{item.name}</span>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onRemove(item, direction)}
                  aria-label={`${t('projects.removeDependency')} : ${item.name}`}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-[rgb(var(--color-text-muted))] hover:text-red-500 md:h-7 md:w-7"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </span>
          ))}
          {canEdit ? (
            <button
              type="button"
              onClick={() => onAdd(direction)}
              className="inline-flex min-h-11 items-center gap-1 text-label font-semibold text-[rgb(var(--color-accent))] hover:underline md:min-h-9"
            >
              <Plus size={14} aria-hidden="true" /> {t('projects.addBlocker')}
            </button>
          ) : items.length === 0 && <span className="text-sm text-[rgb(var(--color-text-muted))]">{t('popups.history.none')}</span>}
        </TaskDetailRow>
      </section>
    );
  };

  return (
    <div>
      {row('blockedBy', blockedBy)}
      {row('blocks', blocks)}
    </div>
  );
};

export default TeamTaskDependencyColumns;
