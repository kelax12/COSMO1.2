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

import { useRef } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject } from '@/modules/team-projects';
import type { ProjectStatus } from '@/modules/org-config';
import { useT } from '@/i18n/useT';
import { useScrollVirtualizer } from '@/lib/hooks/use-scroll-virtualizer';
import TeamTasksTableRow, { type TeamTasksRowHandlers } from './TeamTasksTableRow';
import type { TaskColumnId, TaskTableLine } from './team-tasks-table.helpers';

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
  /** Libellé d'un en-tête de groupe, et sa bascule repliée / dépliée. */
  groupLabel: (key: string) => { label: string; dot?: string };
  onToggleGroup: (key: string) => void;
  sortIndicator: (field: 'name' | 'priority' | 'deadline' | 'estimatedTime') => string;
  onSort: (field: 'name' | 'priority' | 'deadline' | 'estimatedTime') => void;
}

const ESTIMATED_ROW = 47;
const NO_STATUSES: ProjectStatus[] = [];

const TeamTasksTable = ({
  lines, columns, projectById, memberById, categoryNameOf, statusesByProject, currentUserId, unreadCommentsByTask,
  selectMode, selectedIds, blockedTaskIds, handlers, groupLabel, onToggleGroup, sortIndicator, onSort,
}: TeamTasksTableProps) => {
  const { t } = useT('org');
  const pf = useT('portfolio');
  const tableRef = useRef<HTMLDivElement>(null);
  const { items, measureElement, padTop, padBottom } = useScrollVirtualizer({
    ref: tableRef,
    count: lines.length,
    estimateSize: (i) => (lines[i]?.kind === 'group' ? 35 : ESTIMATED_ROW),
    overscan: 8,
    getItemKey: (i) => lines[i]?.key ?? i,
  });
  const show = (c: TaskColumnId) => columns.includes(c);
  const colCount = 4 + columns.length;

  const th = 'px-2 py-2 whitespace-nowrap';
  const sortable = (field: 'name' | 'priority' | 'deadline' | 'estimatedTime', label: string, className: string, width?: string) => (
    <th className={`cursor-pointer ${className}`} style={width ? { width } : undefined} onClick={() => onSort(field)}
      aria-sort={sortIndicator(field) ? (sortIndicator(field).includes('↑') ? 'ascending' : 'descending') : undefined}>
      {label}{sortIndicator(field)}
    </th>
  );

  return (
    <div ref={tableRef} data-guide-id="tasks-list" className="table-container shadow-sm overflow-x-auto">
      <table className="data-table data-table--plain data-table--compact w-full [&_th]:!px-2 [&_td]:!px-2" style={{ minWidth: `${560 + columns.length * 110}px` }} aria-label={pf.t('taskTable.tableAria')} aria-rowcount={lines.length}>
        <thead>
          <tr>
            <th className={th} style={{ width: '40px' }}><span className="sr-only">{t('projects.selectMode')}</span></th>
            <th className={th} style={{ width: '40px' }}><span className="sr-only">{t('projects.tasksTabColComplete')}</span></th>
            {sortable('name', t('projects.tasksTabColName'), th)}
            {show('deadline') && sortable('deadline', t('projects.tasksTabColDeadline'), th, '130px')}
            {show('project') && <th className={th} style={{ width: '160px' }}>{t('projects.tasksTabColProject')}</th>}
            {show('status') && <th className={th} style={{ width: '140px' }}>{t('projects.tasksTabColStatus')}</th>}
            {show('assignees') && <th className={th} style={{ width: '150px' }}>{pf.t('taskTable.colAssignees')}</th>}
            {show('priority') && sortable('priority', t('projects.tasksTabColPriority'), th, '130px')}
            {show('duration') && sortable('estimatedTime', t('projects.tasksTabColDuration'), 'text-center px-1 py-2 whitespace-nowrap', '80px')}
            {show('category') && <th className={th} style={{ width: '160px' }}>{pf.t('taskTable.colCategory')}</th>}
            <th className="text-center px-1 py-2 whitespace-nowrap" style={{ width: '70px' }}>{t('projects.tasksTabColActions')}</th>
          </tr>
        </thead>
        <tbody>
          {padTop > 0 && <tr aria-hidden="true"><td colSpan={colCount} style={{ height: padTop, padding: 0 }} /></tr>}
          {items.map((item) => {
            const line = lines[item.index];
            if (!line) return null;
            if (line.kind === 'group') {
              const { label, dot } = groupLabel(line.key);
              return (
                <tr key={line.key} ref={measureElement} data-index={item.index} className="bg-[rgb(var(--color-hover)/0.5)]">
                  {/* `!` : `.data-table td` impose 16 px 24 px et l'emportait (58 px, -40 %). */}
                  <td colSpan={colCount} className="!px-3 !py-[7px]">
                    <button
                      type="button"
                      onClick={() => onToggleGroup(line.key)}
                      aria-expanded={!line.collapsed}
                      aria-label={pf.t('taskTable.groupToggle', { name: label })}
                      className="flex items-center gap-2 text-sm leading-5 font-semibold text-[rgb(var(--color-text-primary))] rounded-md px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
                    >
                      {line.collapsed ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
                      {dot && <span className={`w-2 h-2 rounded-full ${dot}`} aria-hidden="true" />}
                      {label}
                      <span className="tabular-nums text-xs font-medium text-[rgb(var(--color-text-muted))]">{line.count}</span>
                    </button>
                  </td>
                </tr>
              );
            }
            const { task } = line;
            return (
              <TeamTasksTableRow
                key={line.key}
                ref={measureElement}
                index={item.index}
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
