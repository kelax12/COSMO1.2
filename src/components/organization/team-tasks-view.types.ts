import type { TaskColumnId } from './team-tasks-table.helpers';

/** Vue (liste ou tableau), colonnes et axe du tableau : ce que règle « Affichage ». */
export interface TeamTaskColumnsProps {
  columns: readonly TaskColumnId[];
  onColumnsChange: (next: TaskColumnId[]) => void;
  view: 'table' | 'kanban';
  onViewChange: (view: 'table' | 'kanban') => void;
  kanbanGroupBy: 'assignee' | 'status';
  onKanbanGroupByChange: (groupBy: 'assignee' | 'status') => void;
}
