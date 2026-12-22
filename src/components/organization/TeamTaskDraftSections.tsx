import { useMemo, useState } from 'react';
import { Check, Plus, Search, Trash2 } from 'lucide-react';
import { useTeamTasks, type TeamTask } from '@/modules/team-projects';
import type { DependencyDirection } from '@/lib/dependency-graph';
import TaskPopup from './TaskPopup';
import TeamTaskDependencyColumns from './TeamTaskDependencyColumns';
import { useT } from '@/i18n/useT';

// ═══════════════════════════════════════════════════════════════════
// Sous-tâches et dépendances d'une tâche PAS ENCORE CRÉÉE
//
// Une sous-tâche et une dépendance référencent l'id de leur tâche : elles ne
// s'écrivent qu'une fois la tâche créée. Ces deux éditeurs tiennent donc un
// BROUILLON local, appliqué par `useApplyTeamTaskDraft` juste après la
// création : sans eux, il faudrait créer, fermer puis rouvrir la fiche.
// ═══════════════════════════════════════════════════════════════════

const inputClass =
  'flex-1 min-w-0 h-11 px-3.5 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm text-[rgb(var(--color-text-primary))] focus:outline-none focus:border-[rgb(var(--color-accent-solid))]';

export const DraftSubtasksEditor = ({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) => {
  const { t } = useT('org');
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const add = () => {
    const title = draft.trim();
    if (!title) return;
    onChange([...value, title]);
    setDraft('');
  };
  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('taskModal.subtasksTitle')}</h3>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-label font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-9"
        >
          <Plus size={14} aria-hidden="true" /> {t('taskModal.subtasksAdd')}
        </button>
      </div>
      {value.length > 0 && (
        <ul>
          {value.map((title, i) => (
            <li key={`${i}-${title}`} className="group flex items-center rounded-lg hover:bg-[rgb(var(--color-hover))]">
              <span className="min-w-0 flex-1 break-words py-1.5 text-sm text-[rgb(var(--color-text-primary))]">{title}</span>
              <button
                type="button"
                onClick={() => onChange(value.filter((_, idx) => idx !== i))}
                aria-label={t('taskModal.subtasksDelete', { title })}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] hover:text-red-500 focus-visible:opacity-100 md:h-9 md:w-9 md:opacity-0 md:group-hover:opacity-100"
              >
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {adding && (
        <input
          type="text"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
            e.preventDefault();
            add();
          }}
          onBlur={() => { add(); setAdding(false); }}
          placeholder={t('taskModal.subtasksPlaceholder')}
          aria-label={t('taskModal.subtasksPlaceholder')}
          maxLength={200}
          className="h-11 w-full bg-[rgb(var(--color-surface))] px-3 text-sm text-[rgb(var(--color-text-primary))] md:h-10"
        />
      )}
    </>
  );
};

interface DraftDependenciesEditorProps {
  orgId: string;
  /** Projet choisi dans la fiche : les candidates en viennent. */
  projectId: string;
  value: string[];
  onChange: (next: string[]) => void;
  /** Tâches que la nouvelle bloque (colonne de droite). */
  blocks: string[];
  onBlocksChange: (next: string[]) => void;
  /** Le graphe ne se modifie que par un gestionnaire, comme en édition. */
  canEdit: boolean;
}

/**
 * Une tâche neuve n'a aucune arête : elle peut être bloquée par des tâches
 * existantes ET en bloquer d'autres sans jamais former de cycle, tant qu'une
 * même tâche n'est pas des deux côtés (exclue de l'autre colonne). Mêmes
 * lignes qu'en édition (`TeamTaskDependencyColumns`).
 */
export const DraftDependenciesEditor = ({ orgId, projectId, value, onChange, blocks, onBlocksChange, canEdit }: DraftDependenciesEditorProps) => {
  const { t } = useT('org');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState<DependencyDirection | null>(null);
  // Monté avec « Plus de détails » seulement : la lecture ne part pas à l'ouverture de la fiche.
  const { data: tasks = [] } = useTeamTasks(canEdit && projectId ? orgId : undefined);
  const hasProject = !!projectId;
  const byId = useMemo(() => new Map(tasks.map((x) => [x.id, x])), [tasks]);
  const current = adding === 'blocks' ? blocks : value;
  const other = adding === 'blocks' ? value : blocks;
  const setCurrent = adding === 'blocks' ? onBlocksChange : onChange;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const open = tasks.filter((c) => c.projectId === projectId && !other.includes(c.id) && (!c.completed || current.includes(c.id)));
    return (q ? open.filter((c) => c.name.toLowerCase().includes(q)) : open).slice(0, 50);
  }, [tasks, projectId, query, current, other]);

  if (!canEdit) return <p className="text-sm text-[rgb(var(--color-text-muted))]">{t('popups.draft.depsReadOnly')}</p>;
  if (!hasProject) return <p className="text-sm text-[rgb(var(--color-text-muted))]">{t('popups.draft.depsNeedProject')}</p>;

  const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((x): x is TeamTask => !!x);

  return (
    <div>
      <TeamTaskDependencyColumns
        blockedBy={pick(value)}
        blocks={pick(blocks)}
        canEdit
        onAdd={(direction) => { setAdding(direction); setQuery(''); }}
        onRemove={(item, direction) => (direction === 'blocks'
          ? onBlocksChange(blocks.filter((id) => id !== item.id))
          : onChange(value.filter((id) => id !== item.id)))}
      />
      {adding && (
    <TaskPopup title={t(adding === 'blocks' ? 'projects.blocks' : 'projects.blockedBy')} onClose={() => setAdding(null)}>
      <label className="relative mb-2 block shrink-0">
        <span className="sr-only">{t('popups.draft.depsSearch')}</span>
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder={t('popups.draft.depsSearch')}
          className={`${inputClass.replace('h-11', 'h-10').replace('rounded-lg', 'rounded-xl')} w-full pl-9`}
        />
      </label>
      {shown.length === 0 ? (
        <p className="text-xs text-center py-4 text-[rgb(var(--color-text-muted))]">{t('popups.draft.depsNone')}</p>
      ) : (
        <ul className="min-h-0 overflow-y-auto">
          {shown.map((c) => {
            const on = current.includes(c.id);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCurrent(on ? current.filter((id) => id !== c.id) : [...current, c.id])}
                  className="w-full min-h-11 flex items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-[rgb(var(--color-hover))]"
                >
                  <span className="flex-1 min-w-0 truncate text-sm text-[rgb(var(--color-text-primary))]">{c.name}</span>
                  <span
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${
                      on ? 'bg-[rgb(var(--color-accent-solid))] border-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]' : 'border-[rgb(var(--color-border))]'
                    }`}
                    aria-hidden="true"
                  >
                    {on && <Check size={13} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </TaskPopup>
      )}
    </div>
  );
};
