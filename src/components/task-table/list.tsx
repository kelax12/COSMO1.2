// ═══════════════════════════════════════════════════════════════════
// task-table/list — composants de présentation extraits de TaskTable.tsx
// (god-component refactor #6). VirtualizedTaskList (liste mobile) + TaskRow
// (ligne desktop, mémoïsée). La TaskCard mobile vit dans ./TaskCard, les
// formatters dans ./helpers. Aucune logique métier (filtrage/tri =
// task-filtering.ts).
// ═══════════════════════════════════════════════════════════════════
import React, { useRef, useState } from "react";
import { useScrollVirtualizer } from "@/lib/hooks/use-scroll-virtualizer";
import { motion, AnimatePresence } from "framer-motion";
import { Bookmark, Calendar, MoreHorizontal, UserPlus, Trash2, Pencil, ListPlus, ListChecks, Hourglass } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from "@/components/ui/dropdown-menu";
import TaskCategoryIndicator from "@/components/TaskCategoryIndicator";
import { useCategoryLookup } from "@/modules/categories";
import { Task, useUpdateTask } from "@/modules/tasks";
import { DatePopup } from "@/components/ui/date-picker";
import { addDaysToKey, getTimezonePref, todayKeyInTz } from "@/lib/timezone";
import { Friend } from "@/modules/friends";
import { TaskCard } from "./TaskCard";
import { TeamTaskCardLite } from "./TeamTaskCardLite";
import { MobileSectionHeader } from "./MobileSectionHeader";
import { sectionOf, type SectionRow } from "./mobile-sections";
import { isTaskOverdue, formatDeadlineSmart } from "./helpers";
import { useRowOpen } from '@/hooks/use-row-open';
import { useT } from '@/i18n/useT';
import TaskStateBadges from './TaskStateBadges';
import DuplicateArchiveItems from './DuplicateArchiveItems';
import TaskHealthCell from './TaskHealthCell';
import { PersoNameCell, PersoCategoryCell, PersoPriorityCell, PersoDeadlineCell, PersoDurationCell } from './PersoInlineCells';
import type { TeamProject, TeamTask } from "@/modules/team-projects";

// Ligne unifiée perso/entreprise — même liste, deux rendus distincts.
export type UnifiedTaskRow =
  | { kind: 'perso'; id: string; task: Task }
  | { kind: 'entreprise'; id: string; task: TeamTask; project: TeamProject | undefined };

// Re-export des formatters pour compat avec d'éventuels imports existants.
export { formatDate, formatDeadlineSmart, formatDuration } from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// VirtualizedTaskList — rendu virtualisé au-delà de VIRTUALIZE_THRESHOLD
// items. En dessous, on garde AnimatePresence + map pour préserver les
// animations spring d'entrée/sortie. Au-delà, on utilise react-virtual
// pour ne monter que les cards visibles + un overscan de 5.
// ═══════════════════════════════════════════════════════════════════
const VIRTUALIZE_THRESHOLD = 50;
const ESTIMATED_CARD_HEIGHT = 62;

interface VirtualizedTaskListProps {
  rows: (UnifiedTaskRow | SectionRow)[];
  /** « Tout replanifier », porté par la section « En retard ». */
  onSnoozeAll?: (deadline: string) => void;
  addToListMode: boolean;
  /**
   * Ce que la case de gauche fait vraiment : ranger dans une LISTE, ou
   * SÉLECTIONNER pour une action groupée. Les deux modes partagent le rendu,
   * pas le nom accessible (C-55, WCAG 4.1.2).
   */
  selectionKind?: 'list' | 'select';
  selectedForListIds: string[];
  onToggleTaskForList?: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenCollaborator: (id: string) => void;
  onSelectTask: (id: string) => void;
  onAddToList: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onScheduleTask: (task: Task) => void;
  onSnooze: (id: string, deadline: string) => void;
  onArchive?: (task: Task) => void;
  collaboratorsByTask: Map<string, string[]>;
  pendingCollaboratorTaskIds: Set<string>;
  friends: Friend[];
  onToggleTeamComplete: (task: TeamTask) => void;
  onEditTeamTask: (task: TeamTask) => void;
}

export const VirtualizedTaskList: React.FC<VirtualizedTaskListProps> = (props) => {
  const { rows } = props;
  const listRef = useRef<HTMLDivElement>(null);

  // Une ligne rangée sous son jour n'a pas à le redire ; « Plus tard » si.
  const sectioned = rows[0]?.kind === 'section';
  const firstTaskId = rows.find((row) => row.kind === 'perso')?.id;

  const cardProps = (task: Task) => ({
    task,
    addToListMode: props.addToListMode,
    selectionKind: props.selectionKind,
    selectedForListIds: props.selectedForListIds,
    onToggleTaskForList: props.onToggleTaskForList,
    onToggleComplete: props.onToggleComplete,
    onToggleBookmark: props.onToggleBookmark,
    onOpenCollaborator: props.onOpenCollaborator,
    onSelectTask: props.onSelectTask,
    onAddToList: props.onAddToList,
    onDeleteTask: props.onDeleteTask,
    onScheduleTask: props.onScheduleTask,
    onSnooze: props.onSnooze,
    onArchive: props.onArchive,
    collaboratorsByTask: props.collaboratorsByTask,
    pendingCollaboratorTaskIds: props.pendingCollaboratorTaskIds,
    friends: props.friends,
  });

  const renderRow = (row: UnifiedTaskRow | SectionRow, index: number, refProp?: React.Ref<HTMLDivElement>) => {
    if (row.kind === 'section') {
      return <MobileSectionHeader key={row.id} ref={refProp} row={row} onSnoozeAll={props.onSnoozeAll} />;
    }
    const next = rows[index + 1];
    const layout = {
      section: sectioned ? sectionOf(row.task.deadline) : undefined,
      separated: index > 0 && rows[index - 1].kind !== 'section',
      last: !next || next.kind === 'section',
    };
    return row.kind === 'perso'
      ? <TaskCard key={row.id} ref={refProp} {...cardProps(row.task)} {...layout} isFirst={row.id === firstTaskId} />
      : (
        <TeamTaskCardLite
          key={row.id}
          ref={refProp}
          {...layout}
          task={row.task}
          project={row.project}
          onToggleComplete={props.onToggleTeamComplete}
          onEdit={props.onEditTeamTask}
        />
      );
  };

  // Le seuil compte des tâches : les titres de section ne le rapprochent pas.
  const virtualized = rows.filter((row) => row.kind !== 'section').length >= VIRTUALIZE_THRESHOLD;
  const { items, measureElement, padTop, padBottom } = useScrollVirtualizer({
    ref: listRef,
    count: virtualized ? rows.length : 0,
    estimateSize: () => ESTIMATED_CARD_HEIGHT,
    getItemKey: (index) => rows[index]?.id ?? index,
    overscan: 8,
  });

  // En dessous du seuil, garder AnimatePresence pour les anims
  if (!virtualized) {
    return (
      // `initial={false}` : les lignes présentes à l'arrivée ne s'animent pas, seules celles qui viennent ou partent.
      <AnimatePresence mode="popLayout" initial={false}>
        {rows.map((row, index) => renderRow(row, index))}
      </AnimatePresence>
    );
  }

  // Au-delà : virtualisation (pas d'AnimatePresence — incompatible avec le
  // mounting/unmounting agressif du virtualizer)
  return (
    <div ref={listRef} style={{ paddingTop: padTop, paddingBottom: padBottom }}>
      {items.map((virtualItem) => (
        <div key={virtualItem.key} data-index={virtualItem.index} ref={measureElement}>
          {renderRow(rows[virtualItem.index], virtualItem.index)}
        </div>
      ))}
    </div>
  );
};

// ═══════════════════════════════════════════════════════════════════
// Desktop TaskRow — extrait au niveau module et mémoïsé (shallow). Une ligne
// ne re-render que si SA tâche (ou un flag de vue) change, pas quand une autre
// tâche bascule. Les handlers parents sont stables (useCallback / setState).
// ═══════════════════════════════════════════════════════════════════
interface TaskRowProps {
  task: Task;
  addToListMode: boolean;
  /** Cf. `VirtualizedTaskListProps` : deux modes, un rendu, deux noms (C-55). */
  selectionKind?: 'list' | 'select';
  selectedForListIds: string[];
  activeQuickFilter: 'none' | 'bookmarked' | 'completed' | 'overdue' | 'collaboration' | 'archived';
  showCompleted: boolean;
  onSelectTask: (id: string) => void;
  onToggleTaskForList?: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onScheduleTask: (task: Task) => void;
  onAddToList: (id: string) => void;
  onOpenCollaborator: (id: string) => void;
  onDuplicate: (id: string) => void;
  onDeleteTask: (id: string) => void;
  onSnooze: (id: string, deadline: string) => void;
  onArchive?: (task: Task) => void;
  collaboratorsByTask: Map<string, string[]>;
  pendingCollaboratorTaskIds: Set<string>;
  friends: Friend[];
}

/** Compteur sous-tâches (#12) : « 2/5 » quand la checklist existe. */
const SubtaskCount = ({ subtasks = [] }: { subtasks?: Task['subtasks'] }) => {
  const { t } = useT('tasks');
  if (subtasks.length === 0) return null;
  return (
    <span
      className="inline-flex items-center gap-1 text-xs px-1.5 py-0.5 rounded-md shrink-0"
      style={{ backgroundColor: 'rgb(var(--color-hover))', color: 'rgb(var(--color-text-secondary))' }}
      title={t('card.subtasksDone')}
    >
      <ListChecks size={12} aria-hidden="true" />
      {subtasks.filter(s => s.completed).length}/{subtasks.length}
    </span>
  );
};

export const TaskRow = React.memo(({
  task,
  addToListMode,
  selectionKind = 'list',
  selectedForListIds,
  activeQuickFilter,
  onSelectTask,
  onToggleTaskForList,
  onToggleComplete,
  onToggleBookmark,
  onScheduleTask,
  onAddToList,
  onOpenCollaborator,
  onDuplicate,
  onDeleteTask,
  onSnooze,
  onArchive,
  collaboratorsByTask,
  pendingCollaboratorTaskIds,
  friends,
}: TaskRowProps) => {
  const { t } = useT('tasks');
  const rowOpen = useRowOpen(() => { if (!addToListMode) onSelectTask(task.id); });
  const { mutate: updateTask } = useUpdateTask();
  // « Choisir » remplace le contenu du sous-menu par le calendrier (même
  // pattern qu'OverdueBanner : une seule couche, pas de course au focus).
  const [snoozeCalendar, setSnoozeCalendar] = useState(false);
  const getCategoryById = useCategoryLookup();
  const category = getCategoryById(task.category);
  const overdue = isTaskOverdue(task.deadline, task.completed);

  // Micro-animation de complétion (#47) : check dessiné (draw 200 ms) +
  // strikethrough, puis la mutation part après 300 ms — le moment de
  // récompense est le seul instant émotionnel positif de l'app, il mérite
  // mieux qu'une bascule sèche. Pas de confetti — de la précision.
  const [isValidating, setIsValidating] = React.useState(false);
  const showChecked = task.completed || isValidating;
  const handleToggle = () => {
    if (task.completed) { onToggleComplete(task.id); return; }
    if (isValidating) return;
    setIsValidating(true);
    setTimeout(() => { onToggleComplete(task.id); setIsValidating(false); }, 300);
  };
  // Navigation clavier (#45) : ↑/↓ = ligne précédente/suivante, Entrée = ouvrir,
  // x = compléter. Chaque <tr> est focusable ; le déplacement passe par les
  // siblings DOM — zéro état partagé, fonctionne avec tri/filtres.
  const handleRowKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
    if (addToListMode) return;
    if (e.target !== e.currentTarget) return; // saisie dans un bouton enfant
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      onSelectTask(task.id);
    } else if (e.key.toLowerCase() === 'x') {
      e.preventDefault();
      onToggleComplete(task.id);
    }
  };

  return (
    <tr
      tabIndex={addToListMode ? -1 : 0}
      onKeyDown={handleRowKeyDown}
      aria-label={task.name}
      className={`animate-fade-in transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/60 focus-visible:ring-inset ${addToListMode ? 'cursor-default' : 'cursor-pointer'} ${task.completed && !addToListMode ? 'opacity-75' : ''}`}
      {...rowOpen}
      style={{
        backgroundColor: addToListMode
          ? (selectedForListIds.includes(task.id) ? 'rgba(59, 130, 246, 0.1)' : 'transparent')
          : (activeQuickFilter === 'overdue'
              ? 'rgb(var(--color-error) / 0.3)'
              // AM-5 : 0,12 et non 0,2. À 20 %, le texte secondaire d'une tâche
              // favorite tombait à 4,43:1 en thème Gris.
              : (task.bookmarked ? 'rgba(234, 179, 8, 0.12)' : 'transparent')),
        borderLeft: addToListMode
          ? (selectedForListIds.includes(task.id) ? '4px solid #3B82F6' : '3px solid transparent')
          : (activeQuickFilter === 'overdue'
              ? '4px solid rgb(var(--color-error))'
              : (task.bookmarked ? '4px solid #EAB308' : '3px solid transparent'))
      }}
    >
      <td className="px-2 py-4 whitespace-nowrap">
        <div className="flex items-center gap-5">
          <AnimatePresence>
            {addToListMode && (
              <motion.div
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: 28, opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                className="shrink-0 flex items-center"
              >
                <motion.button
                  onClick={() => onToggleTaskForList?.(task.id)}
                  // 🔴 C-55 — cette case n'avait NI nom, NI rôle, NI état. Un
                  // lecteur d'écran annonçait « bouton », sans rien d'autre,
                  // pour le contrôle qui porte toute la sélection multiple
                  // (WCAG 4.1.2). La carte MOBILE le faisait déjà
                  // correctement ; c'est le rendu desktop qui, au lieu de
                  // REMPLACER la case « terminée », en AJOUTE une seconde à
                  // côté — d'où l'arbre d'accessibilité qui n'annonçait que
                  // « Marquer … comme terminée », ce qu'A-3 avait relevé sans
                  // pouvoir le confirmer.
                  role="checkbox"
                  aria-checked={selectedForListIds.includes(task.id)}
                  aria-label={
                    selectionKind === 'select'
                      ? t(
                          selectedForListIds.includes(task.id)
                            ? 'table.deselectTaskAria'
                            : 'table.selectTaskAria',
                          { name: task.name },
                        )
                      : t(
                          selectedForListIds.includes(task.id)
                            ? 'card.removeFromList'
                            : 'card.addToListShort',
                        )
                  }
                  animate={{}}
                  whileHover={{ scale: 1.15 }}
                  whileTap={{ scale: 0.88 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                  className={`w-6 h-6 rounded-sm border-2 flex items-center justify-center shrink-0 ${
                    selectedForListIds.includes(task.id)
                      ? 'bg-[rgb(var(--color-accent-solid))] border-[rgb(var(--color-accent-solid))]'
                      : 'border-[rgb(var(--color-border-strong))]'
                  }`}
                >
                  <motion.svg
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{
                      scale: selectedForListIds.includes(task.id) ? 1 : 0,
                      opacity: selectedForListIds.includes(task.id) ? 1 : 0,
                    }}
                    transition={{ type: 'spring', stiffness: 500, damping: 25 }}
                    className="w-3.5 h-3.5 text-white"
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </motion.svg>
                </motion.button>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            onClick={handleToggle}
            role="checkbox"
            aria-checked={showChecked}
            aria-label={task.completed ? t('card.markUndone') : t('card.markDone')}
            animate={isValidating ? { scale: [1, 1.25, 1] } : {}}
            transition={{ duration: 0.25, ease: 'easeOut' }}
            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all shrink-0 ${
              showChecked
                ? 'bg-[rgb(var(--color-accent-solid))] border-[rgb(var(--color-accent-solid))]'
                : addToListMode
                  ? 'border-[rgb(var(--color-border-strong))] hover:border-[rgb(var(--color-accent))]'
                  : 'border-[rgb(var(--color-border-strong))] hover:border-[rgb(var(--color-accent))]'
            }`}
          >
            {showChecked && (
              <svg className="w-3 h-3 text-[rgb(var(--color-accent-solid-foreground))]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <motion.path
                  initial={isValidating ? { pathLength: 0 } : false}
                  animate={{ pathLength: 1 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M5 13l4 4L19 7"
                />
              </svg>
            )}
          </motion.button>
        </div>
      </td>
      <td className="px-2 py-4">
        <div className="flex justify-center">
          <TaskCategoryIndicator category={task.category} />
        </div>
      </td>
      <td className={`w-full max-w-0 font-medium ${addToListMode ? 'px-1' : 'px-2'} py-4 text-base transition-all duration-200 ${showChecked ? 'line-through' : ''}`}
          style={{ color: showChecked ? 'rgb(var(--color-text-muted))' : 'rgb(var(--color-text-primary))' }}>
        <div className="flex items-center gap-2">
          {addToListMode
            ? <span className="truncate" title={task.name}>{task.name}</span>
            : <span className="min-w-0 flex"><PersoNameCell task={task} /></span>}
          <TaskStateBadges task={task} withHealth={false} />
          <SubtaskCount subtasks={task.subtasks} />
          {task.sharedBy ? (
            <span className="text-xs bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] px-2 py-0.5 rounded-full shrink-0">{task.sharedBy}</span>
          ) : task.isCollaborative && (collaboratorsByTask.get(task.id)?.length ?? 0) > 0 ? (
            <button type="button" onClick={(e) => { e.stopPropagation(); onOpenCollaborator(task.id); }} aria-label={t('rowMenu.collaborator')}
              className="flex items-center gap-1 shrink-0 rounded-full p-0.5 transition-colors hover:bg-[rgb(var(--color-hover))]">
              {(collaboratorsByTask.get(task.id) ?? [])
                // Masque les utilisateurs supprimés (id non résolu en ami) au
                // lieu d'afficher leur UUID brut dans le tableau.
                .map((id) => ({ id, friend: friends.find((f) => f.userId === id || f.id === id || f.name === id) }))
                .filter((c): c is { id: string; friend: Friend } => !!c.friend)
                .map(({ id, friend }) => (
                  <span
                    key={id}
                    className="text-xs bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] px-2 py-0.5 rounded-full"
                    title={friend.name}
                  >
                    {friend.name}
                  </span>
                ))}
              {pendingCollaboratorTaskIds.has(task.id) && (
                <span title={t('card.pendingInvite')} className="inline-flex shrink-0">
                  <Hourglass
                    size={14}
                    className="text-amber-500"
                    aria-label={t('card.pendingInvite')}
                  />
                </span>
              )}
            </button>
          ) : null}
        </div>
      </td>
      <td className="px-1 py-4 whitespace-nowrap">
        <TaskHealthCell
          name={task.name}
          health={task.health}
          done={task.completed}
          onSetHealth={(health) => updateTask({ id: task.id, updates: { health } })}
          onMarkDone={() => onToggleComplete(task.id)}
        />
      </td>
      {/* Édition en ligne (PersoInlineCells) : chaque cellule a son panneau. */}
      <td className="px-2 py-4 whitespace-nowrap">
        <PersoCategoryCell task={task} category={category} />
      </td>
      <td className={`text-center ${addToListMode ? 'px-0' : 'px-1'} py-4 whitespace-nowrap`}>
        <PersoPriorityCell task={task} />
      </td>
      <td className={`${addToListMode ? 'px-0' : 'px-2'} py-4 whitespace-nowrap text-base font-medium text-center`}>
        {activeQuickFilter === 'completed'
          // `<time>` : une date relative à aujourd'hui (« dimanche », « 8 octobre »),
          // que la garde visuelle masque (`MASQUES`, e2e/visual-regression.spec.ts).
          ? (task.completedAt ? <time dateTime={task.completedAt}>{formatDeadlineSmart(task.completedAt)}</time> : '—')
          : <PersoDeadlineCell task={task} />}
      </td>
      <td className="text-center px-1 py-4 whitespace-nowrap"><PersoDurationCell task={task} /></td>
      <td className="px-2 py-4 whitespace-nowrap text-center">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              aria-label={t('rowMenu.aria', { name: task.name })}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors hover:bg-[rgb(var(--color-hover))]"
              style={{ color: 'rgb(var(--color-text-muted))' }}
            >
              <MoreHorizontal size={18} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => onSelectTask(task.id)}>
              <Pencil aria-hidden="true" /> {t('rowMenu.edit')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onToggleBookmark(task.id)}>
              <Bookmark aria-hidden="true" /> {task.bookmarked ? t('rowMenu.unbookmark') : t('rowMenu.bookmark')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => onAddToList(task.id)}>
              <ListPlus aria-hidden="true" /> {t('card.addToList')}
            </DropdownMenuItem>
            {!task.completed && (
              <DropdownMenuItem onClick={() => onScheduleTask(task)}>
                <Calendar aria-hidden="true" /> {t('rowMenu.schedule')}
              </DropdownMenuItem>
            )}
            {/* Snooze (#8) : report rapide de la deadline d'une tâche en retard */}
            {overdue && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Hourglass aria-hidden="true" /> {t('snooze.menu')}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                      <DropdownMenuItem
                        onClick={() => {
                          onSnooze(task.id, addDaysToKey(todayKeyInTz(getTimezonePref()), 1));
                        }}
                      >
                        {t('snooze.tomorrow')}
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => setSnoozeCalendar(true)}>
                        {t('snooze.chooseDate')}
                      </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuItem onClick={() => onOpenCollaborator(task.id)}>
              <UserPlus aria-hidden="true" /> {t('rowMenu.collaborator')}
            </DropdownMenuItem>
            <DuplicateArchiveItems task={task} onDuplicate={onDuplicate} onArchive={onArchive} />
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onClick={() => onDeleteTask(task.id)}
              className="!text-red-500 focus:!text-red-500"
            >
              <Trash2 className="!text-red-500" aria-hidden="true" /> {t('rowMenu.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {snoozeCalendar && (
          <DatePopup
            title={task.name}
            value={task.deadline}
            allowClear={false}
            onClose={() => setSnoozeCalendar(false)}
            onSelect={(day) => { if (day) onSnooze(task.id, day); }}
          />
        )}
      </td>
    </tr>
  );
});
