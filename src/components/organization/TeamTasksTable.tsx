// ═══════════════════════════════════════════════════════════════════
// Tableau des tâches d'équipe, VIRTUALISÉ (audit, M1 point 5)
//
// Jusqu'ici le tableau peignait cent lignes puis « Afficher la suite » : à
// mille tâches, chaque tranche ajoutait neuf cellules et deux menus par ligne,
// et l'écran finissait par peindre tout l'ensemble. Seules les lignes proches
// de la partie visible sont montées (`useScrollVirtualizer`, qui suit le
// défilement du `<main>`).
//
// Le tableau reste un `<table>` : des lignes d'espacement en haut et en bas
// tiennent la hauteur, et chaque ligne rendue est mesurée (hauteurs variables).
// ═══════════════════════════════════════════════════════════════════

import { useMemo, useRef } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import type { ProjectStatus } from '@/modules/org-config';
import { useT } from '@/i18n/useT';
import { useScrollVirtualizer } from '@/lib/hooks/use-scroll-virtualizer';
import TeamTasksTableRow, { type TeamTasksRowHandlers } from './TeamTasksTableRow';
import { marginRows, type TaskColumnId, type TaskTableLine } from './team-tasks-table.helpers';
import type { TaskGroupLabel } from './task-group-labels';
import type { TaskSortCriterion } from './task-filters';
import { cardCell } from './task-row-styles';

interface TeamTasksTableProps {
  lines: TaskTableLine[];
  columns: readonly TaskColumnId[];
  projectById: Map<string, TeamProject>;
  memberById: Map<string, OrgMember>;
  categoryNameOf: (id: string) => string | undefined;
  /** Statuts propres par projet (mig. 197). */
  statusesByProject: Map<string, ProjectStatus[]>;
  currentUserId?: string;
  unreadCommentsByTask: Map<string, number>;
  selectMode: boolean;
  selectedIds: ReadonlySet<string>;
  /** Tâches qu'une dépendance non terminée bloque : statut affiché « Bloquée ». */
  blockedTaskIds: ReadonlySet<string>;
  handlers: TeamTasksRowHandlers;
  /** Titre d'un groupe, et sa bascule repliée / dépliée. */
  groupLabel: (key: string) => TaskGroupLabel;
  onToggleGroup: (key: string) => void;
  /** Sans groupe (tri par nom ou durée), le tableau n'a pas de marge. */
  grouped: boolean;
  sort: TaskSortCriterion;
}

const ROW_HEIGHT = { gap: 18, group: 58, task: 60 } as const;
const NO_STATUSES: ProjectStatus[] = [];

const TeamTasksTable = ({
  lines, columns, projectById, memberById, categoryNameOf, statusesByProject, currentUserId, unreadCommentsByTask,
  selectMode, selectedIds, blockedTaskIds, handlers, groupLabel, onToggleGroup, grouped, sort,
}: TeamTasksTableProps) => {
  const { t } = useT('org');
  const pf = useT('portfolio');
  const tableRef = useRef<HTMLDivElement>(null);
  const rows = useMemo(() => marginRows(lines), [lines]);
  const { items, measureElement, padTop, padBottom } = useScrollVirtualizer({
    ref: tableRef,
    count: rows.length,
    estimateSize: (i) => ROW_HEIGHT[rows[i]?.kind ?? 'task'],
    overscan: 8,
    getItemKey: (i) => rows[i]?.key ?? i,
  });
  const show = (c: TaskColumnId) => columns.includes(c);
  const colCount = 4 + columns.length + (grouped ? 1 : 0);

  const marginCell = (lead?: { key: string; count: number }, collapsed = false) => {
    if (!grouped) return undefined;
    if (!lead) return <td className="w-[132px]" />;
    const { label, sub, current, dot, danger } = groupLabel(lead.key);
    const count = pf.tp('templates.taskCount', lead.count);
    return (
      <td className="w-[132px] align-top pr-3 pt-2" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          onClick={() => onToggleGroup(lead.key)}
          aria-expanded={!collapsed}
          aria-label={pf.t('taskTable.groupToggle', { name: label })}
          className="group/margin w-full text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
        >
          <span className={`flex items-center gap-1.5 text-lg leading-6 font-bold ${danger ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-primary))]'}`}>
            {dot && <span className={`w-2 h-2 rounded-full shrink-0 ${dot}`} aria-hidden="true" />}
            <span className="truncate" title={label}>{label}</span>
            {collapsed
              ? <ChevronRight size={14} className="shrink-0" aria-hidden="true" />
              : <ChevronDown size={14} className="shrink-0 opacity-0 group-hover/margin:opacity-100 group-focus-visible/margin:opacity-100" aria-hidden="true" />}
          </span>
          <span className={`block text-label ${current ? 'font-semibold text-[rgb(var(--color-accent-text))]' : 'text-[rgb(var(--color-text-muted))]'}`}>{sub ?? count}</span>
        </button>
      </td>
    );
  };

  return (
    <div ref={tableRef} data-guide-id="tasks-list" className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0" style={{ minWidth: `${440 + columns.length * 100}px` }} aria-label={pf.t('taskTable.tableAria')} aria-rowcount={lines.length}>
        <thead className="sr-only">
          <tr>
            {grouped && <th>{pf.t('taskTable.colGroup')}</th>}
            <th>{t('projects.selectMode')}</th>
            <th>{t('projects.tasksTabColComplete')}</th>
            <th>{t('projects.tasksTabColName')}</th>
            {show('deadline') && <th>{t('projects.tasksTabColDeadline')}</th>}
            {show('project') && <th>{t('projects.tasksTabColProject')}</th>}
            {show('status') && <th>{t('projects.tasksTabColStatus')}</th>}
            {show('assignees') && <th>{pf.t('taskTable.colAssignees')}</th>}
            {show('priority') && <th>{t('projects.tasksTabColPriority')}</th>}
            {show('duration') && <th>{t('projects.tasksTabColDuration')}</th>}
            {show('category') && <th>{pf.t('taskTable.colCategory')}</th>}
            <th>{t('projects.tasksTabColActions')}</th>
          </tr>
        </thead>
        <tbody>
          {padTop > 0 && <tr aria-hidden="true"><td colSpan={colCount} style={{ height: padTop, padding: 0 }} /></tr>}
          {items.map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            if (row.kind === 'gap') {
              return <tr key={row.key} ref={measureElement} data-index={item.index} aria-hidden="true"><td colSpan={colCount} style={{ height: ROW_HEIGHT.gap, padding: 0 }} /></tr>;
            }
            if (row.kind === 'group') {
              return (
                <tr key={row.key} ref={measureElement} data-index={item.index} style={{ height: ROW_HEIGHT.group }}>
                  {marginCell(row, true)}
                  <td colSpan={colCount - 1} className={`${cardCell(true, true)} rounded-2xl border-x px-4 text-label text-[rgb(var(--color-text-muted))]`}>
                    {pf.tp('templates.taskCount', row.count)}
                  </td>
                </tr>
              );
            }
            const { task } = row;
            return (
              <TeamTasksTableRow
                key={row.key}
                ref={measureElement}
                index={item.index}
                margin={marginCell(row.lead)}
                first={row.first}
                last={row.last}
                sort={sort}
                task={task}
                project={projectById.get(task.projectId)}
                columns={columns}
                memberById={memberById}
                currentUserId={currentUserId}
                categoryName={task.categoryId ? categoryNameOf(task.categoryId) : undefined}
                projectStatuses={statusesByProject.get(task.projectId) ?? NO_STATUSES}
                unreadComments={unreadCommentsByTask.get(task.id) ?? 0}
                selectMode={selectMode}
                selected={selectedIds.has(task.id)}
                blocked={blockedTaskIds.has(task.id) && !task.completed}
                handlers={handlers}
              />
            );
          })}
          {padBottom > 0 && <tr aria-hidden="true"><td colSpan={colCount} style={{ height: padBottom, padding: 0 }} /></tr>}
        </tbody>
      </table>
    </div>
  );
};

export default TeamTasksTable;
