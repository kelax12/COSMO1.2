import { forwardRef, memo, useState, type ReactNode } from 'react';
import { Pencil, Trash2, MoreHorizontal, UserPlus, CalendarPlus, MessageSquare, ListPlus, ChevronDown, AlertTriangle, Activity } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
} from '@/components/ui/dropdown-menu';
import { resolveListColor } from '@/pages/tasks/list-colors';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { DateCalendarPanel, DATE_PANEL_CLASS } from '@/components/ui/date-picker';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject, TeamProjectHealth, TeamTask, TeamTaskStatus, UpdateTeamTaskInput } from '@/modules/team-projects';
import { NameCell, ProjectCell, CategoryCell, DurationCell } from './TeamTasksInlineCells';
import HealthStateMenu from './HealthStateMenu';
import type { ProjectStatus } from '@/modules/org-config';
import { formatDeadlineSmart } from '@/components/task-table/helpers';
import { useT } from '@/i18n/useT';
import {
  projectColor, STATUS_ORDER, STATUS_META, taskDisplayStatus,
  PRIORITY_META,
} from './team-projects.helpers';
import { priorityWordsOf } from './priority-words';
import { HEALTH_DOT, HEALTHS } from './health-state.helpers';
import { isOverdue } from '@/lib/deadline';
import MemberAvatar from './MemberAvatar';
import CosmoTooltip from '@/components/ui/cosmo-tooltip';
import { TeamBlockedLock } from '@/components/task-table/BlockedLock';
import TaskSelectCheckbox from './TaskSelectCheckbox';
import type { TaskColumnId } from './team-tasks-table.helpers';
import type { TaskSortCriterion } from './task-filters';
import { cardCell } from './task-row-styles';

export interface TeamTasksRowHandlers {
  open: (task: TeamTask) => void;
  toggleComplete: (task: TeamTask) => void;
  setStatus: (task: TeamTask, status: TeamTaskStatus) => void;
  /** Statut propre au projet (mig. 197) ; il écrit le statut COSMO correspondant. */
  setCustomStatus: (task: TeamTask, statusId: string) => void;
  /** État déclaré (mig. 204), même menu que les KR. */
  setHealth: (task: TeamTask, health: TeamProjectHealth) => void;
  setPriority: (task: TeamTask, priority: number) => void;
  setDeadline: (task: TeamTask, deadline: string) => void;
  /** Édition en ligne des autres champs (nom, projet, durée, catégorie). */
  update: (task: TeamTask, input: UpdateTeamTaskInput) => void;
  projectOptions: readonly { id: string; name: string; color: string }[];
  categoryOptions: readonly { id: string; label: string }[];
  assign?: (task: TeamTask) => void;
  schedule: (task: TeamTask) => void;
  remove: (task: TeamTask) => void;
  toggleSelect: (task: TeamTask) => void;
  /** Listes MANUELLES de l'organisation (mig. 203) : « Ajouter à une liste » du menu ⋯. */
  lists?: readonly { id: string; name: string; color: string; taskIds: string[] }[];
  toggleList?: (task: TeamTask, listId: string, inList: boolean) => void;
  editReason: (task: TeamTask) => string | undefined;
  deleteReason: (task: TeamTask) => string | undefined;
}

interface TeamTasksTableRowProps {
  task: TeamTask;
  project?: TeamProject;
  columns: readonly TaskColumnId[];
  memberById: Map<string, OrgMember>;
  currentUserId?: string;
  categoryName?: string;
  /** Statuts propres du projet de la tâche (mig. 197), [] = les cinq statuts COSMO. */
  projectStatuses: readonly ProjectStatus[];
  unreadComments: number;
  selectMode: boolean;
  selected: boolean;
  /** Bloquée par une dépendance non terminée : le statut affiché devient « Bloquée ». */
  /** Bloquée par une tâche non terminée, et elle-même pas terminée (calculé par le tableau). */
  blocked: boolean;
  handlers: TeamTasksRowHandlers;
  /** Index pour la mesure du virtualiseur. */
  index: number;
  /** Cellule de marge (titre du groupe), absente d'une liste plate. */
  margin?: ReactNode;
  /** Bords du bloc blanc : première et dernière ligne du groupe. */
  first: boolean;
  last: boolean;
  /** Critère de tri : ce que la marge dit déjà ne se répète pas sur la ligne. */
  sort: TaskSortCriterion;
}

/** Visible au survol et au clavier ; toujours visible sans souris. */
const QUIET = '[@media(hover:hover)]:opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 has-[[data-state=open]]:opacity-100';

const cellBtn = 'inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 transition-colors hover:bg-[rgb(var(--color-hover))] disabled:cursor-not-allowed disabled:hover:bg-transparent';

/**
 * Colonne « Assignés » : jusqu'ici les avatars vivaient dans
 * la cellule du nom et m'EXCLUAIENT, si bien qu'une tâche à moi seul paraissait
 * « à personne ». « Vous » passe en tête, en toutes lettres.
 */
const AssigneesCell = ({ task, memberById, currentUserId }: Pick<TeamTasksTableRowProps, 'task' | 'memberById' | 'currentUserId'>) => {
  const { t } = useT('portfolio');
  const mine = !!currentUserId && task.assigneeIds.includes(currentUserId);
  const others = task.assigneeIds.filter((id) => id !== currentUserId);
  if (!mine && others.length === 0) {
    return <span className="text-xs text-[rgb(var(--color-text-muted))]">{t('taskTable.nobody')}</span>;
  }
  const names = [mine ? t('taskTable.you') : null, ...others.map((id) => memberById.get(id)?.displayName)].filter(Boolean).join(', ');
  return (
    <span className="inline-flex items-center gap-1.5 min-w-0" aria-label={names}>
      {mine && (
        <span className="shrink-0 rounded-full px-2 py-0.5 text-caption font-semibold bg-[rgb(var(--color-accent)/0.12)] text-[rgb(var(--color-accent))]">
          {t('taskTable.you')}
        </span>
      )}
      {others.length > 0 && (
        <span className="flex -space-x-1.5 shrink-0">
          {others.slice(0, 3).map((id) => {
            const m = memberById.get(id);
            return m ? (
              <CosmoTooltip key={id} label={m.displayName}>
                <span className="rounded-full ring-2 ring-[rgb(var(--color-surface))]">
                  <MemberAvatar avatar={m.avatar} name={m.displayName} size={23} />
                </span>
              </CosmoTooltip>
            ) : null;
          })}
          {others.length > 3 && (
            <span className="w-[25px] h-[25px] rounded-full bg-[rgb(var(--color-hover))] ring-2 ring-[rgb(var(--color-surface))] flex items-center justify-center text-caption font-bold text-[rgb(var(--color-text-muted))]">
              +{others.length - 3}
            </span>
          )}
        </span>
      )}
    </span>
  );
};

/** Échéance éditable dans la ligne : le calendrier COSMO, sans ouvrir la fiche. */
const DeadlineCell = ({ task, disabledReason, onChange }: { task: TeamTask; disabledReason?: string; onChange: (d: string) => void }) => {
  const { t } = useT('portfolio');
  const org = useT('org');
  const [open, setOpen] = useState(false);
  const overdue = isOverdue(task.deadline, task.completed);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={!!disabledReason}
        title={disabledReason}
        aria-label={t('taskTable.deadlineAria', { name: task.name })}
        className={`${cellBtn} text-sm`}
      >
        {task.deadline
          ? (
            <span className={overdue ? 'inline-flex items-center gap-1 text-[rgb(var(--color-danger-text))] font-semibold' : ''}>
              {/* Jamais la couleur seule : le retard a aussi son signe et son nom. */}
              {overdue && <AlertTriangle size={13} role="img" aria-label={t('lot7Tasks.viewOverdue')} />}
              {formatDeadlineSmart(task.deadline)}
            </span>
          )
          : <span className="text-xs text-[rgb(var(--color-text-muted))]">{org.t('projects.tasksTabNoDeadline')}</span>}
      </PopoverTrigger>
      <PopoverContent align="start" className={DATE_PANEL_CLASS}>
        <DateCalendarPanel
          value={task.deadline}
          onSelect={(d) => {
            setOpen(false);
            if (d !== (task.deadline ?? '')) onChange(d);
          }}
        />
      </PopoverContent>
    </Popover>
  );
};

/** Nom, et ce qui l'accompagne : blocage, projet (quand sa colonne est masquée), non lus, état déclaré. */
const NameColumn = ({ cell, task, project, blocked, unreadComments, handlers }: Pick<TeamTasksTableRowProps, 'task' | 'project' | 'blocked' | 'unreadComments' | 'handlers'> & { cell: string }) => {
  const { tp } = useT('org');
  const pf = useT('portfolio');
  const editReason = handlers.editReason(task);
  return (
      <td className={`${cell} w-full max-w-0 text-base font-medium ${task.completed ? 'line-through' : ''}`}
          style={{ color: task.completed ? 'rgb(var(--color-text-muted))' : 'rgb(var(--color-text-primary))' }}>
        <div className="flex items-center gap-2 min-w-0">
          <span className="min-w-0 flex" onClick={(e) => e.stopPropagation()}><NameCell task={task} disabledReason={editReason} onSave={(name) => handlers.update(task, { name })} /></span>{blocked && <TeamBlockedLock task={task} />}
          {/* Commentaires non lus (mig. 109). */}
          {unreadComments > 0 && (
            <span
              className="inline-flex items-center gap-1 shrink-0 rounded-full bg-red-500 text-white text-caption font-bold px-1.5 py-0.5"
              title={tp('common.unreadComments', unreadComments)}
            >
              <MessageSquare size={10} aria-hidden="true" />
              {unreadComments}
            </span>
          )}
          {task.health && !task.completed && (
            <span className="ml-auto inline-flex items-center shrink-0" onClick={(e) => e.stopPropagation()}>
              <HealthStateMenu
                health={task.health}
                done={task.completed}
                onSetHealth={(h) => handlers.setHealth(task, h)}
                onMarkDone={() => handlers.toggleComplete(task)}
                ariaLabel={pf.t('healthMenu.taskAria', { name: task.name })}
                disabledReason={editReason}
              />
              {task.health !== 'on_track' && (
                <span className="text-caption font-medium text-[rgb(var(--color-text-secondary))]">{pf.t(`health.${task.health}`)}</span>
              )}
            </span>
          )}
        </div>
        {project && (
          <span className="flex items-center gap-1.5 px-1.5 text-label font-normal text-[rgb(var(--color-text-muted))]" title={project.name}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${projectColor(project.color).dot}`} aria-hidden="true" />
            <span className="truncate">{project.name}</span>
          </span>
        )}
      </td>
  );
};

/** Statut COSMO ou statut propre au projet, modifiable d'un clic. */
const StatusCell = ({ task, blocked, projectStatuses, handlers }: Pick<TeamTasksTableRowProps, 'task' | 'blocked' | 'projectStatuses' | 'handlers'>) => {
  const { t } = useT('org');
  const editReason = handlers.editReason(task);
  const display = blocked ? STATUS_META.blocked : taskDisplayStatus(task);
  const custom = !blocked && task.customStatusId ? projectStatuses.find((s) => s.id === task.customStatusId) : undefined;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!!editReason}
        title={editReason}
        className="group inline-flex items-center gap-1.5 min-h-9 px-1.5 text-sm rounded-md font-medium transition-colors hover:bg-[rgb(var(--color-hover))] disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ color: 'rgb(var(--color-text-secondary))' }} aria-label={t('projects.tasksTabStatusAria', { name: task.name })}
      >
        {custom ? (
          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: custom.color }} aria-hidden="true" />
        ) : (
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${display.dot}`} aria-hidden="true" />
        )}
        <span className="truncate max-w-[90px]">{custom?.name ?? t(display.labelKey as Parameters<typeof t>[0])}</span>
        <ChevronDown size={14} className={`shrink-0 text-[rgb(var(--color-text-muted))] group-disabled:hidden ${QUIET}`} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {projectStatuses.map((s) => (
          <DropdownMenuItem key={s.id} onClick={() => s.id !== task.customStatusId && handlers.setCustomStatus(task, s.id)}>
            <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} aria-hidden="true" />
            {s.name}
          </DropdownMenuItem>
        ))}
        {projectStatuses.length > 0 && <DropdownMenuSeparator />}
        {STATUS_ORDER.map((st) => (
          <DropdownMenuItem key={st} onClick={() => handlers.setStatus(task, st)}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${STATUS_META[st].dot}`} aria-hidden="true" />
            {t(STATUS_META[st].labelKey as Parameters<typeof t>[0])}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** Priorité en toutes lettres (« 1 · Critique »), éditable dans la ligne. */
const PriorityCell = ({ task, disabledReason, onPick }: { task: TeamTask; disabledReason?: string; onPick: (p: number) => void }) => {
  const pf = useT('portfolio');
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={!!disabledReason}
        title={disabledReason}
        aria-label={pf.t('taskTable.priorityAria', { name: task.name })}
        className={`${cellBtn} text-sm text-[rgb(var(--color-text-primary))]`}
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_META[task.priority]?.dot ?? ''}`} aria-hidden="true" />
        {priorityWordsOf(task.priority)}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center">
        {[1, 2, 3, 4, 5].map((p) => (
          <DropdownMenuItem key={p} onClick={() => p !== task.priority && onPick(p)}>
            <span className={`w-2 h-2 rounded-full shrink-0 ${PRIORITY_META[p].dot}`} aria-hidden="true" />
            {priorityWordsOf(p)}
            {p === task.priority && <span className="ml-auto text-xs" aria-hidden="true">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** L'état déclaré, dans « ⋯ » : la ligne n'en porte une marque que s'il est déclaré. */
const HealthSubmenu = ({ task, disabledReason, onSetHealth }: { task: TeamTask; disabledReason?: string; onSetHealth: (h: TeamProjectHealth) => void }) => {
  const pf = useT('portfolio');
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger disabled={!!disabledReason}>
        <Activity aria-hidden="true" /> {pf.t('krExec.statusLabel')}
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        {HEALTHS.map((h) => (
          <DropdownMenuItem key={h} onClick={() => onSetHealth(h)}>
            <span className={`w-2 h-2 rounded-full ${HEALTH_DOT[h]}`} aria-hidden="true" />
            {pf.t(`health.${h}`)}
            {task.health === h && <span className="ml-auto text-xs" aria-hidden="true">✓</span>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
};

const TeamTasksTableRow = forwardRef<HTMLTableRowElement, TeamTasksTableRowProps>(({
  task, project, columns, memberById, currentUserId, categoryName, projectStatuses, unreadComments,
  selectMode, selected, blocked, handlers, index, margin, first, last, sort,
}, ref) => {
  const { t } = useT('org');
  const pf = useT('portfolio');
  const color = project ? projectColor(project.color) : projectColor('blue');
  const cell = cardCell(first, last, selected);
  const quietDeadline = sort === 'deadline' && !isOverdue(task.deadline, task.completed);
  // Seules les priorités hautes s'annoncent ; les autres se règlent au survol.
  const quietPriority = sort === 'priority' || task.priority > 2;
  const editReason = handlers.editReason(task);
  const deleteReason = handlers.deleteReason(task);
  const show = (c: TaskColumnId) => columns.includes(c);

  return (
    <tr
      ref={ref}
      data-index={index}
      data-guide-item
      className="group/row h-[60px] cursor-pointer"
      onClick={() => (selectMode ? handlers.toggleSelect(task) : handlers.open(task))}
    >
      {margin}
      <td className={`${cell} pl-3`} data-edge="start" onClick={(e) => e.stopPropagation()}>
        <div className={`flex justify-center ${selectMode || selected ? '' : QUIET}`}>
          <TaskSelectCheckbox square name={task.name} checked={selected} onToggle={() => handlers.toggleSelect(task)} />
        </div>
      </td>
      <td className={cell} onClick={(e) => e.stopPropagation()}>
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => handlers.toggleComplete(task)}
            // Droits : grisée ET expliquée, jamais refusée après coup.
            disabled={!!editReason}
            title={editReason}
            role="checkbox"
            aria-checked={task.completed}
            aria-label={task.completed ? t('projects.markIncomplete') : t('projects.markComplete')}
            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
              task.completed
                ? 'bg-[rgb(var(--color-accent-solid))] border-[rgb(var(--color-accent-solid))]'
                : 'border-[rgb(var(--color-border-strong))] hover:border-[rgb(var(--color-accent))]'
            }`}
          >
            {task.completed && (
              <svg className="w-3 h-3 text-[rgb(var(--color-accent-solid-foreground))]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            )}
          </button>
        </div>
      </td>
      <NameColumn cell={cell} task={task} project={show('project') ? undefined : project} blocked={blocked} unreadComments={unreadComments} handlers={handlers} />
      {show('deadline') && (
        <td onClick={(e) => e.stopPropagation()} className={cell}>
          <div className={quietDeadline ? QUIET : ''}><DeadlineCell task={task} disabledReason={editReason} onChange={(d) => handlers.setDeadline(task, d)} /></div>
        </td>
      )}
      {show('project') && (
        <td onClick={(e) => e.stopPropagation()} className={cell}>
          <span className={`inline-block w-2 h-2 mr-1 rounded-full ${color.dot}`} aria-hidden="true" />
          <ProjectCell task={task} projects={handlers.projectOptions} disabledReason={editReason} onPick={(projectId) => handlers.update(task, { projectId, customStatusId: null })} />
        </td>
      )}
      {show('status') && (
        <td onClick={(e) => e.stopPropagation()} className={cell}>
          <StatusCell task={task} blocked={blocked} projectStatuses={projectStatuses} handlers={handlers} />
        </td>
      )}
      {show('assignees') && (
        <td onClick={(e) => e.stopPropagation()} className={cell}>
          <button type="button" disabled={!handlers.assign} onClick={() => handlers.assign?.(task)} aria-label={pf.t('taskTable.editAssigneesAria', { name: task.name })} className={cellBtn}>
            <AssigneesCell task={task} memberById={memberById} currentUserId={currentUserId} />
          </button>
        </td>
      )}
      {show('priority') && (
        <td onClick={(e) => e.stopPropagation()} className={cell}>
          <div className={quietPriority ? QUIET : ''}><PriorityCell task={task} disabledReason={editReason} onPick={(p) => handlers.setPriority(task, p)} /></div>
        </td>
      )}
      {show('duration') && (
        <td onClick={(e) => e.stopPropagation()} className={`${cell} text-center`}>
          <DurationCell task={task} disabledReason={editReason} onPick={(estimatedTime) => handlers.update(task, { estimatedTime })} />
        </td>
      )}
      {show('category') && (
        <td onClick={(e) => e.stopPropagation()} className={`${cell} max-w-[160px]`}>
          <CategoryCell task={task} categoryName={categoryName} categories={handlers.categoryOptions} disabledReason={editReason} onPick={(categoryId) => handlers.update(task, { categoryId })} />
        </td>
      )}
      <td onClick={(e) => e.stopPropagation()} data-edge="end" className={`${cell} text-center`}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              aria-label={t('projects.tasksTabActionsAria', { name: task.name })}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md transition-colors hover:bg-[rgb(var(--color-hover))]"
              style={{ color: 'rgb(var(--color-text-muted))' }}
            >
              <MoreHorizontal size={18} />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {/* Grisé plutôt que masqué (audit). */}
            <DropdownMenuItem disabled={!!editReason} title={editReason} onClick={() => handlers.open(task)}>
              <Pencil aria-hidden="true" /> {t('projects.tasksTabEdit')}
            </DropdownMenuItem>
            {handlers.assign && (
              <DropdownMenuItem onClick={() => handlers.assign?.(task)}>
                <UserPlus aria-hidden="true" /> {t('projects.tasksTabAssignAction')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => handlers.schedule(task)}>
              <CalendarPlus aria-hidden="true" /> {t('projects.tasksTabScheduleAction')}
            </DropdownMenuItem>
            <HealthSubmenu task={task} disabledReason={editReason} onSetHealth={(h) => handlers.setHealth(task, h)} />
            {handlers.toggleList && handlers.lists && handlers.lists.length > 0 && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ListPlus aria-hidden="true" /> {t('teamLists.addToList')}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
                  {handlers.lists.map((list) => {
                    const inList = list.taskIds.includes(task.id);
                    return (
                      <DropdownMenuCheckboxItem
                        key={list.id}
                        checked={inList}
                        onSelect={(e) => e.preventDefault()}
                        onCheckedChange={() => handlers.toggleList?.(task, list.id, inList)}
                      >
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: resolveListColor(list.color) }} aria-hidden="true" />
                        <span className="truncate">{list.name}</span>
                      </DropdownMenuCheckboxItem>
                    );
                  })}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuItem
              variant="destructive"
              disabled={!!deleteReason}
              onClick={() => handlers.remove(task)}
              className="!text-red-500 focus:!text-red-500 flex-wrap"
            >
              <Trash2 className="!text-red-500" aria-hidden="true" /> {t('common.deleteAction')}
              {deleteReason && (
                <span className="basis-full text-caption font-normal text-[rgb(var(--color-text-muted))] max-w-56">{deleteReason}</span>
              )}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
});
TeamTasksTableRow.displayName = 'TeamTasksTableRow';

export default memo(TeamTasksTableRow);
