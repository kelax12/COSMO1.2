// L'en-tête de l'onglet Tâches : la rangée de commandes et son panneau, branchés
// sur les filtres, les listes (mig. 203), le tri et la sélection.

import { useMemo, useState } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { VIRTUAL_TODAY_ID } from '@/pages/tasks/task-page-filter';
import { filterByStatus } from './team-projects.helpers';
import { NewProjectButton } from './ProjectsToolbar';
import FilterPresets from './FilterPresets';
import TeamTaskListsBar from './TeamTaskListsBar';
import TeamTasksControls from './TeamTasksControls';
import TeamTasksFilterPanel from './TeamTasksFilterPanel';
import TeamTasksSortControl from './TeamTasksToolbar';
import TeamTasksViewControls from './TeamTasksViewControls';
import type { OrgTaskFilters, TaskSortCriterion } from './task-filters';
import type { TeamTaskColumnsProps } from './team-tasks-view.types';
import type { useTeamTaskLists } from './use-team-task-lists';
import type { TeamTasksBulk } from './use-team-tasks-bulk';

interface TeamTasksHeaderProps {
  filters: OrgTaskFilters;
  setFilters: (patch: Partial<OrgTaskFilters>) => void;
  currentUserId?: string;
  /** Tâches chargées et projets actifs : la base des compteurs des vues rapides. */
  tasks: TeamTask[];
  projects: TeamProject[];
  members: OrgMember[];
  teams: OrgTeam[];
  categoryNameOf: (id: string) => string | undefined;
  lists: ReturnType<typeof useTeamTaskLists>;
  bulk: TeamTasksBulk;
  isMobile: boolean;
  hasVisibleTasks: boolean;
  sortDirection: 'asc' | 'desc';
  onSortField: (field: TaskSortCriterion) => void;
  onToggleSortDirection: () => void;
  view: TeamTaskColumnsProps;
  createDeniedReason?: string;
  onCreate: () => void;
  shownLabel: string | null;
}

const TeamTasksHeader = ({
  filters, setFilters, currentUserId, tasks, projects, members, teams, categoryNameOf, lists, bulk, isMobile,
  hasVisibleTasks, sortDirection, onSortField, onToggleSortDirection, view, createDeniedReason, onCreate, shownLabel,
}: TeamTasksHeaderProps) => {
  const { t } = useT('org');
  const [panelOpen, setPanelOpen] = useState(false);

  const counts = useMemo(() => {
    const ids = new Set(projects.map((p) => p.id));
    const active = tasks.filter((task) => ids.has(task.projectId));
    const open = filterByStatus(active, 'open');
    return {
      all: open.length,
      mine: open.filter((task) => !!currentUserId && task.assigneeIds.includes(currentUserId)).length,
      overdue: filterByStatus(active, 'overdue').length,
    };
  }, [tasks, projects, currentUserId]);

  const activeListName = lists.selectedListId === VIRTUAL_TODAY_ID
    ? t('projects.deadlineGroupToday')
    : lists.lists.find((l) => l.id === lists.selectedListId)?.name;
  // La barre des listes vit dans le panneau, sauf pendant « ajouter des
  // tâches » : sa validation doit rester sous la main.
  const listsBar = <TeamTaskListsBar controller={lists} selection={bulk} />;
  const addingToList = !!lists.selectingTasksForListId;
  // Le tableau a ses cases en permanence ; la liste mobile et le kanban passent
  // par le mode sélection.
  const selecting = view.view === 'kanban' || isMobile;
  const toggleSelectMode = () => {
    if (bulk.selectMode) bulk.exitSelectMode();
    else {
      bulk.setSelectMode(true);
      setPanelOpen(false);
    }
  };

  return (
    <>
      {addingToList && listsBar}
      <TeamTasksControls
        filters={filters}
        setFilters={setFilters}
        currentUserId={currentUserId}
        counts={counts}
        members={members}
        teams={teams}
        projects={projects}
        categoryNameOf={categoryNameOf}
        activeListName={activeListName}
        onClearList={lists.clearListFilter}
        isMobile={isMobile}
        panelOpen={panelOpen && !addingToList}
        onPanelOpenChange={setPanelOpen}
        shownLabel={shownLabel}
        sort={(
          <TeamTasksSortControl
            sortField={filters.group}
            onSortField={onSortField}
            sortDirection={sortDirection}
            onToggleSortDirection={onToggleSortDirection}
          />
        )}
        create={(
          <NewProjectButton
            canCreateProject={!createDeniedReason}
            createDeniedReason={createDeniedReason}
            onNewProject={onCreate}
            label={t('projects.tasksTabNewTask')}
            guideId="tasks-new"
          />
        )}
        panel={(
          <TeamTasksFilterPanel
            filters={filters}
            setFilters={setFilters}
            members={members}
            teams={teams}
            currentUserId={currentUserId}
            lists={addingToList ? undefined : listsBar}
            shortcuts={(
              <FilterPresets
                filters={filters} setFilters={setFilters} defaultStatus="open" currentUserId={currentUserId} hiddenKeys={['overdue']}
                selectMode={bulk.selectMode}
                onToggleSelect={selecting && (hasVisibleTasks || bulk.selectMode) ? toggleSelectMode : undefined}
              />
            )}
            display={<TeamTasksViewControls {...view} />}
          />
        )}
      />
    </>
  );
};

export default TeamTasksHeader;
