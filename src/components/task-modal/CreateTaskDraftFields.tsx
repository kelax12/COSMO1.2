// Sous-tâches, dépendances et listes d'une tâche perso, au format de la
// fiche d'équipe : le titre de section et son action, puis les lignes.
import { useState } from 'react';
import { ArrowUpRight, Check, Plus, Search, Trash2, X } from 'lucide-react';
import TaskPopup from '@/components/organization/TaskPopup';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { InlineForm } from '@/components/add-to-list/shared';
import { dependencyCandidates, dependencyEdge, type DependencyDirection } from '@/lib/dependency-graph';
import { useTaskDependencies, useTasks, type Subtask, type Task } from '@/modules/tasks';
import type { useCreateList } from '@/modules/lists';
import { resolveListColor } from '@/pages/tasks/list-colors';
import { useT } from '@/i18n/useT';
import TaskDependenciesField from './TaskDependenciesField';

const MAX_SUBTASKS = 50;
const ADD = 'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-label font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))] md:min-h-9';

const SUB_ACTION = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] focus-visible:opacity-100 md:h-9 md:w-9 md:opacity-0 md:group-hover:opacity-100';

export const DraftSubtasks = ({ value, onChange, checkable = false, onPromote }: {
  value: Subtask[];
  onChange: (next: Subtask[]) => void;
  /** Tâche existante : une étape se coche. */
  checkable?: boolean;
  /** Tâche existante : une étape devient une tâche. */
  onPromote?: (id: string) => void;
}) => {
  const { t } = useT('tasks');
  const [draft, setDraft] = useState('');
  const [adding, setAdding] = useState(false);
  const add = () => {
    const name = draft.trim();
    if (!name || value.length >= MAX_SUBTASKS) return;
    onChange([...value, { id: crypto.randomUUID(), name, completed: false }]);
    setDraft('');
  };
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('subtasks.label')}</h3>
        <button type="button" onClick={() => setAdding(true)} className={ADD}>
          <Plus size={14} aria-hidden="true" /> {t('subtasks.add')}
        </button>
      </div>
      {value.length > 0 && (
        <ul>
          {value.map((sub) => (
            <li key={sub.id} className="group flex items-center rounded-lg hover:bg-[rgb(var(--color-hover))]">
              {checkable && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={sub.completed}
                  aria-label={t(sub.completed ? 'subtasks.uncheck' : 'subtasks.check', { name: sub.name })}
                  onClick={() => onChange(value.map((s) => (s.id === sub.id ? { ...s, completed: !s.completed } : s)))}
                  className="flex h-11 w-9 shrink-0 items-center justify-start md:h-9 md:w-8"
                >
                  <span aria-hidden="true" className={`flex h-5 w-5 items-center justify-center rounded-md border-2 ${sub.completed ? 'border-[rgb(var(--color-accent-solid))] bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]' : 'border-[rgb(var(--color-border-strong))]'}`}>
                    {sub.completed && <Check size={12} strokeWidth={3} />}
                  </span>
                </button>
              )}
              <span className={`min-w-0 flex-1 break-words py-1.5 text-sm ${sub.completed ? 'text-[rgb(var(--color-text-muted))] line-through' : 'text-[rgb(var(--color-text-primary))]'}`}>{sub.name}</span>
              {onPromote && !sub.completed && (
                <button type="button" onClick={() => onPromote(sub.id)} aria-label={t('subtasks.promote', { name: sub.name })} title={t('subtasks.promote', { name: sub.name })} className={`${SUB_ACTION} hover:text-[rgb(var(--color-text-primary))]`}>
                  <ArrowUpRight size={14} aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onChange(value.filter((s) => s.id !== sub.id))}
                aria-label={t('subtasks.delete', { name: sub.name })}
                className={`${SUB_ACTION} hover:text-red-500`}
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
          placeholder={t('subtasks.placeholder')}
          aria-label={t('subtasks.add')}
          maxLength={200}
          className="h-11 w-full bg-[rgb(var(--color-surface))] px-3 text-sm text-[rgb(var(--color-text-primary))] md:h-10"
        />
      )}
    </section>
  );
};

/** Id provisoire de la tâche en cours d'écriture dans le graphe. */
const DRAFT_ID = 'draft';

interface DraftDependenciesProps {
  blockedBy: string[];
  blocks: string[];
  onChange: (next: { blockedByIds: string[]; blocksIds: string[] }) => void;
}

/** Choix des tâches liées à une tâche pas encore créée. Ce qui fermerait une boucle est grisé. */
const DraftDependencyPicker = ({ direction, blockedBy, blocks, onChange, onClose, own }: DraftDependenciesProps & {
  direction: DependencyDirection;
  onClose: () => void;
  own: Task[];
}) => {
  const { t } = useT('tasks');
  const [query, setQuery] = useState('');
  const { data: dependencies = [] } = useTaskDependencies();
  const value = direction === 'blockedBy' ? blockedBy : blocks;
  const edges = [
    ...dependencies,
    ...blockedBy.map((id) => dependencyEdge(DRAFT_ID, id, 'blockedBy')),
    ...blocks.map((id) => dependencyEdge(DRAFT_ID, id, 'blocks')),
  ];
  const shown = dependencyCandidates({
    tasks: own.filter((x) => !x.completed || value.includes(x.id)),
    dependencies: edges,
    task: { id: DRAFT_ID, name: '', completed: false, priority: 0 } as Task,
    direction,
    query,
  }).slice(0, 50);
  const toggle = (id: string) => {
    const next = value.includes(id) ? value.filter((x) => x !== id) : [...value, id];
    onChange(direction === 'blockedBy' ? { blockedByIds: next, blocksIds: blocks } : { blockedByIds: blockedBy, blocksIds: next });
  };
  return (
    <TaskPopup title={t(direction === 'blockedBy' ? 'dependencies.addBlocker' : 'dependencies.addBlocked')} onClose={onClose}>
      <label className="relative mb-2 block shrink-0">
        <span className="sr-only">{t('dependencies.searchPlaceholder')}</span>
        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }}
          placeholder={t('dependencies.searchPlaceholder')}
          className="h-10 w-full rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] pl-9 pr-3 text-sm text-[rgb(var(--color-text-primary))]"
        />
      </label>
      {shown.length === 0 ? (
        <p className="py-4 text-center text-sm text-[rgb(var(--color-text-muted))]">{own.length === 0 ? t('dependencies.noCandidate') : t('dependencies.noMatch')}</p>
      ) : (
        <ul className="min-h-0 overflow-y-auto">
          {shown.map(({ task: x, selectable, alreadyLinked }) => {
            const on = value.includes(x.id);
            return (
              <li key={x.id}>
                <button
                  type="button"
                  aria-pressed={on}
                  disabled={!on && !selectable}
                  onClick={() => toggle(x.id)}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-[rgb(var(--color-hover))] disabled:opacity-55"
                >
                  <span className="min-w-0 flex-1 truncate text-sm text-[rgb(var(--color-text-primary))]">{x.name}</span>
                  {!on && !selectable && <span className="shrink-0 text-xs text-[rgb(var(--color-text-muted))]">{t(alreadyLinked ? 'dependencies.alreadyLinked' : 'dependencies.wouldCycle')}</span>}
                  <span aria-hidden="true" className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${on ? 'border-[rgb(var(--color-accent-solid))] bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]' : 'border-[rgb(var(--color-border))]'}`}>
                    {on && <Check size={13} />}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </TaskPopup>
  );
};

/** Dépendances d'une tâche en création : un brouillon, relié juste après « Créer ». */
export const DraftDependencies = (p: DraftDependenciesProps) => {
  const [picking, setPicking] = useState<DependencyDirection | null>(null);
  const { data: allTasks = [] } = useTasks();
  // Mes tâches seulement : une arête entre deux comptes est refusée (mig. 137).
  const own = allTasks.filter((x) => !x.sharedBy);
  return (
    <TaskDependenciesField
      blockedBy={own.filter((x) => p.blockedBy.includes(x.id))}
      blocks={own.filter((x) => p.blocks.includes(x.id))}
      onAdd={setPicking}
      onRemove={({ id }) => p.onChange({ blockedByIds: p.blockedBy.filter((x) => x !== id), blocksIds: p.blocks.filter((x) => x !== id) })}
    >
      {picking && <DraftDependencyPicker {...p} own={own} direction={picking} onClose={() => setPicking(null)} />}
    </TaskDependenciesField>
  );
};

interface DraftListsProps {
  lists: Array<{ id: string; name: string; color: string }>;
  value: string[];
  onChange: (next: string[]) => void;
  createListMutation: ReturnType<typeof useCreateList>;
}

/** Listes, comme en entreprise : « Ajouter à une liste » ouvre toutes les listes, les choisies restent en pastilles. */
export const DraftLists = ({ lists, value, onChange, createListMutation }: DraftListsProps) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const create = (name: string, color: string) => {
    createListMutation.mutate({ name, color }, { onSuccess: (list) => onChange([...value, list.id]) });
    setCreating(false);
  };

  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{t('lists.sectionTitleShort')}</h3>
        <button type="button" onClick={() => { setOpen(true); setCreating(false); }} className={ADD}>
          <Plus size={14} aria-hidden="true" /> {t('card.addToList')}
        </button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {lists.filter((l) => value.includes(l.id)).map((list) => {
          const hex = resolveListColor(list.color);
          return (
            <span key={list.id} className="inline-flex h-8 items-center gap-1.5 rounded-full pl-2.5 pr-1 text-xs font-semibold text-[rgb(var(--color-text-primary))]" style={{ backgroundColor: `${hex}22` }}>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: hex }} aria-hidden="true" />
              {list.name}
              <button type="button" onClick={() => toggle(list.id)} aria-label={`${tCommon('actions.remove')} : ${list.name}`} className="inline-flex h-6 w-6 items-center justify-center rounded-full opacity-60 hover:opacity-100">
                <X size={12} aria-hidden="true" />
              </button>
            </span>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent overlayClassName="backdrop-blur-none" className="flex max-h-[80dvh] flex-col gap-2 overflow-hidden sm:max-w-[26rem]">
          <DialogHeader>
            <DialogTitle className="text-sm font-semibold">{t('card.addToList')}</DialogTitle>
          </DialogHeader>
          <div className="min-h-0 overflow-y-auto">
            {creating ? (
              <InlineForm onSave={create} onCancel={() => setCreating(false)} />
            ) : (
              <button type="button" onClick={() => setCreating(true)} className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]">
                <Plus size={16} aria-hidden="true" /> {t('lists.newList')}
              </button>
            )}
            <div role="group" aria-label={t('lists.sectionTitleShort')}>
              {lists.map((list) => {
                const on = value.includes(list.id);
                return (
                  <button key={list.id} type="button" aria-pressed={on} onClick={() => toggle(list.id)} className="flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-[rgb(var(--color-hover))]">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: resolveListColor(list.color) }} aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-[rgb(var(--color-text-primary))]">{list.name}</span>
                    {on && <Check size={16} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent))]" />}
                  </button>
                );
              })}
            </div>
          </div>
          <button type="button" onClick={() => setOpen(false)} className="min-h-10 shrink-0 self-end rounded-lg px-4 text-sm font-semibold text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]">
            {tCommon('actions.confirm')}
          </button>
        </DialogContent>
      </Dialog>
    </section>
  );
};
