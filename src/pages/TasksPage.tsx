import React, { useState, useEffect, useRef, useMemo } from 'react';
import TaskTable from '@/components/TaskTable';
import TaskFilter from '@/components/TaskFilter';
import TasksSummary from '@/components/TasksSummary';
import DeadlineCalendar from '@/components/DeadlineCalendar';
import ListActionsSheet from '@/components/ListActionsSheet';
import { Plus } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation } from 'react-router';
import { useLazyMount } from '@/hooks/use-lazy-mount';
import { CreateTaskModal } from '@/pages/tasks-prefill';

// Module tasks - Hooks indépendants
import { useTasks, useUpdateTask } from '@/modules/tasks';
import { useTasksPageArchive } from './tasks/useTasksPageArchive';
import { useCategories } from '@/modules/categories';

// Module lists
import {
  useDeleteList,
  tasksInList,
  tasksDueToday,
  type TaskList,
} from '@/modules/lists';

// ═══════════════════════════════════════════════════════════════════
import { usePriorityRange, useTaskSortPrefs, SORT_PREF_ALL_TASKS_KEY } from '@/modules/ui-states';
import PageTutorial from '@/components/tutorial/PageTutorial';
import { useTutorial } from '@/components/tutorial/useTutorial';
import { tasksTutorialStepsDesktop } from '@/tutorials/tasks.desktop';
import { tasksTutorialStepsMobile } from '@/tutorials/tasks.mobile';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { TaskListSkeleton } from '@/components/skeletons';
import { filterTasksForPage, VIRTUAL_TODAY_ID } from './tasks/task-page-filter';
import TaskListsBar from './tasks/TaskListsBar';
import { colorOptions, resolveListColor } from './tasks/list-colors';
import TasksHeader from './tasks/TasksHeader';
import TasksErrorState from './tasks/TasksErrorState';
import MobileTaskSearch from './tasks/MobileTaskSearch';
import ActiveFiltersRow from './tasks/ActiveFiltersRow';
import ActiveQuickFilterChip from './tasks/ActiveQuickFilterChip';
import { enterDelay } from './tasks/enter-delay';
import { useHiddenWhileSearching } from './tasks/search-open.store';
import { useChipLongPress } from './tasks/useChipLongPress';
import { useTaskLists } from './tasks/useTaskLists';
import { FocusTaskContext } from './tasks/focus-task';
import { focusIdOf, useFocusTask } from './tasks/useFocusTask';
import TaskFocusHero from './tasks/TaskFocusHero';
import { useT } from '@/i18n/useT';
import { useTasksView } from '@/components/task-board/view-mode.store';

// C-117 · feuille ouverte à la demande : son code ne pèse plus sur l'ouverture de /tasks.
const ShareListSheet = React.lazy(() => import('@/components/ShareListSheet'));
// Vue Tableau (mig. 214) : la vue Liste ne paie rien pour elle.
const TaskBoard = React.lazy(() => import('@/components/task-board/TaskBoard'));

const TasksPage: React.FC = () => {
  const { t } = useT('tasks');
  const isMobile = useIsMobile();
  const tasksView = useTasksView();
  // Tutoriel séparé desktop / mobile : flag localStorage distinct par variante
  // pour que basculer de l'un à l'autre (rotation tablette) ré-affiche le tour
  // adapté au viewport courant.
  const tutorial = useTutorial(isMobile ? 'tasks_mobile' : 'tasks_desktop', 600, !isMobile);
  const tutorialSteps = isMobile ? tasksTutorialStepsMobile : tasksTutorialStepsDesktop;
  // TASKS - Depuis le module tasks
  const { data: tasks = [], isLoading: isTasksLoading, isError: isTasksError, error: tasksError, refetch: refetchTasks } = useTasks();
  // Nécessaire au filtre par branche de catégorie (tâche 12) : filtrer
  // « Travail » doit aussi remonter les tâches de ses sous-catégories.
  const { data: categories = [] } = useCategories();
  const updateTaskMutation = useUpdateTask();


  // LISTS - Depuis le module lists
  // Tout ce qui concerne les listes — lesquelles, dans quel ordre, laquelle
  // filtre, et comment on les édite — vit dans `useTaskLists`. C'est
  // exactement l'état que `TaskListsBar` consomme : la barre reste pilotée
  // par des props, sans état propre.
  const {
    lists,
    orderedLists,
    createListMutation,
    updateListMutation,
    showCreateList, setShowCreateList,
    newListName, setNewListName,
    newListColor, setNewListColor,
    hoveredListId, setHoveredListId,
    editingListId, editListName, setEditListName, editListColor, setEditListColor,
    selectingTasksForListId, selectedTasksForList,
    selectedListId, setSelectedListId,
    todayHidden, setTodayHidden,
    handleListSelect,
    clearListFilter,
    startEditList,
    cancelEditList,
    submitEditList,
    deleteListById,
    startSelectingTasks,
    toggleTaskForList,
    confirmAddTasksToList,
    cancelSelectingTasks,
    handleCreateSmartList,
    handleReorderLists,
    commitReorderLists,
    handleToggleDefault,
  } = useTaskLists({
    updateTaskDeadline: (taskId, deadline) => updateTaskMutation.mutate({ id: taskId, updates: { deadline } }),
    t,
  });
  const deleteListMutation = useDeleteList();
  // Liste en cours de partage (ouvre ShareListSheet). null = fermé.
  const [shareListTarget, setShareListTarget] = useState<TaskList | null>(null);
  const shareSheetMounted = useLazyMount(shareListTarget !== null);

  // Menu d'actions de liste (mobile) — ouvert par appui long sur une chip.
  const { actionSheetListId, setActionSheetListId, chipLongPressFired, startChipLongPress, cancelChipLongPress } = useChipLongPress(isMobile);

  const { priorityRange } = usePriorityRange();

  // ═══════════════════════════════════════════════════════════════════
  // État de filtrage LOCAL (migrés depuis TaskContext)
  // ═══════════════════════════════════════════════════════════════════
  const [searchTerm, setSearchTerm] = useState('');
  // Recherche mobile ouverte : elle prend la place de l'en-tête, des listes et des pilules de filtre.
  const { block: hiddenWhileSearching, flex: hiddenWhileSearchingFlex, header: headerClass, list: listClass } = useHiddenWhileSearching(searchTerm);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  // Touche « / » : focus la recherche de la page (#20 — convention GitHub/Gmail).
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      const editable = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      if (e.key === '/' && !e.metaKey && !e.ctrlKey && !e.altKey && !editable) {
        e.preventDefault();
        document.getElementById('search-tasks-main')?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const location = useLocation();
  const [filter, setFilter] = useState('priority');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [showCompleted, setShowCompleted] = useState(false);
  const [showDeadlineCalendar, setShowDeadlineCalendar] = useState(false);
  const [showAddTaskForm, setShowAddTaskForm] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [summaryAtBottom, setSummaryAtBottom] = useState(true);
  const bottomSummaryRef = useRef<HTMLDivElement>(null);

  // L'onglet « Créer » (`MobileCreateSheet`) ouvre le formulaire de création COMPLET sur
  // cette page (et non la capture rapide QuickAddBar, jugée hors sujet ici).
  useEffect(() => {
    const openCreate = (e: Event) => { e.preventDefault(); setShowAddTaskForm(true); };
    window.addEventListener('open-task-create', openCreate);
    return () => window.removeEventListener('open-task-create', openCreate);
  }, []);

  const handleToggleSummaryPosition = () => {
    const newPosition = !summaryAtBottom;
    setSummaryAtBottom(newPosition);
    
    if (newPosition && bottomSummaryRef.current) {
      setTimeout(() => {
        bottomSummaryRef.current?.scrollIntoView({ 
          behavior: 'smooth', 
          block: 'start' 
        });
      }, 100);
    }
  };

  useEffect(() => {
    const state = location.state as { openTaskId?: string; openCreate?: boolean } | null;
    if (state?.openCreate) {
      setShowAddTaskForm(true);
      window.history.replaceState({}, document.title);
    }
    if (state?.openTaskId) {
      setSelectedTaskId(state.openTaskId);
      window.history.replaceState({}, document.title);
    }
  }, [location]);
  
  // Tri mémorisé par liste : chaque liste retient son critère + sa direction
  // (localStorage via ui-states). Clé '__all__' quand aucune liste n'est active.
  const { sortPrefs, setSortPref } = useTaskSortPrefs();
  const sortPrefKey = selectedListId ?? SORT_PREF_ALL_TASKS_KEY;

  useEffect(() => {
    const pref = sortPrefs[sortPrefKey];
    setFilter(pref?.field ?? 'priority');
    setSortDirection(pref?.direction ?? 'asc');
    // Relit uniquement au changement de liste (pas à chaque écriture de pref).
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `sortPrefs` omis : le tri se relit au CHANGEMENT DE LISTE. Le remettre
       reecraserait le tri courant a chaque ecriture de preference, donc juste
       apres que la personne vient de le changer. */
  }, [sortPrefKey]);

  const handleFilterChange = (value: string) => {
    setFilter(value);
    // Changer de critère de tri repart en ordre croissant (cohérent avec TaskTable).
    setSortDirection('asc');
    setSortPref(sortPrefKey, { field: value, direction: 'asc' });
  };

  const toggleSortDirection = () => {
    const next = sortDirection === 'asc' ? 'desc' : 'asc';
    setSortDirection(next);
    setSortPref(sortPrefKey, { field: filter, direction: next });
  };

  const handleSortDirectionChange = (direction: 'asc' | 'desc') => {
    setSortDirection(direction);
    setSortPref(sortPrefKey, { field: filter, direction });
  };

  const handleShowCompletedChange = (show: boolean) => setShowCompleted(show);

  // ═══════════════════════════════════════════════════════════════════
  // Filtrage mémoïsé des tâches (performance)
  // ═══════════════════════════════════════════════════════════════════
  const filteredTasks = useMemo(
    () => filterTasksForPage(tasks, {
      searchTerm,
      selectedCategories,
      priorityRange,
      selectedListId,
      selectingTasksForListId,
      lists,
      categories,
    }),
    [tasks, searchTerm, selectedCategories, priorityRange, selectedListId, selectingTasksForListId, lists, categories]
  );

  // Tête d'affiche du téléphone (maquette 393).
  const focus = useFocusTask(filteredTasks, !!searchTerm || showCompleted || !!selectingTasksForListId, !!selectedListId || selectedCategories.length > 0);

  // Archive « Terminées » en pages serveur, mêmes filtres (V14.1, PER-01).
  const archiveProps = useTasksPageArchive({ searchTerm, selectedCategories, priorityRange, selectedListId, selectingTasksForListId, lists, categories, showCompleted });

  // Compteur de tâches par liste (calculé une fois, partagé entre toutes les
  // chips). Seules les tâches NON terminées comptent — le chiffre représente
  // le reste à faire de la liste, pas son volume total.
  const tasksCountByListId = useMemo(() => {
    const map = new Map<string, number>();
    map.set(VIRTUAL_TODAY_ID, tasksDueToday(tasks).length);
    for (const list of lists) {
      map.set(list.id, tasksInList(list, tasks).filter(t => !t.completed).length);
    }
    return map;
  }, [lists, tasks]);


  if (isTasksError) {
    return <TasksErrorState error={tasksError as Error} onRetry={() => refetchTasks()} />;
  }

  const activeFiltersProps = {
    selectedListId,
    lists,
    selectedCategories,
    searchTerm,
    onClearList: clearListFilter,
    onClearCategories: () => setSelectedCategories([]),
    onClearSearch: () => setSearchTerm(''),
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      // Gouttière mobile = --gutter (16px), unique pour toute l'app.
      // `sm:p-8` reprend la main dès 640px : le desktop est inchangé.
      className="m-page max-md:flex max-md:flex-col p-gutter pt-2 sm:p-8 h-fit min-h-full pb-6 md:min-h-0 md:pb-8"
    >
      {/* Recherche (mobile), ouverte par la loupe de l'en-tête dont elle prend la place. */}
      <MobileTaskSearch searchTerm={searchTerm} onSearchTermChange={setSearchTerm}
        listPicker={{ lists: orderedLists, selectedListId, onSelect: handleListSelect, todayHidden }} />
      <FocusTaskContext.Provider value={focusIdOf(focus)}>
      <div className="max-md:contents flex flex-col gap-row sm:gap-8">
        <div className={headerClass}>
        <TasksHeader
          showDeadlineCalendar={showDeadlineCalendar}
          onToggleCalendar={() => setShowDeadlineCalendar(!showDeadlineCalendar)}
          sort={{ field: filter, direction: sortDirection, onFieldChange: handleFilterChange, onToggleDirection: toggleSortDirection }}
        />
        </div>

        {focus && <TaskFocusHero focus={focus} onOpen={setSelectedTaskId} />}

        <AnimatePresence>
          {showDeadlineCalendar && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.3 }}
              className="max-md:hidden"
            >
              <DeadlineCalendar />
            </motion.div>
          )}
        </AnimatePresence>
        
        <div className={`m-sheet max-md:block grid grid-cols-1 gap-4 sm:gap-8 items-start ${summaryAtBottom ? '' : 'xl:grid-cols-4'}`}>
          <motion.div 
            initial={{ x: -20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={enterDelay(isMobile, 0.4)}
            className={summaryAtBottom ? "" : "xl:col-span-3"}
          >
            {/* `card-plain-mobile` : la liste sort de la carte sous 768px.
                Enfermer une liste pleine largeur dans une carte ajoutait une
                2ᵉ gouttière et volait ~24px de largeur utile par ligne. */}
            <div className="card card-plain-mobile tasks-flat p-0 sm:p-6">
              {!showCompleted && !showAddTaskForm && (
              <div className={hiddenWhileSearching}>
              <TaskListsBar
                lists={lists}
                orderedLists={orderedLists}
                tasksCountByListId={tasksCountByListId}
                isMobile={isMobile}
                colorOptions={colorOptions}
                resolveListColor={resolveListColor}
                chipLongPressFired={chipLongPressFired}
                selectedListId={selectedListId}
                setSelectedListId={setSelectedListId}
                hoveredListId={hoveredListId}
                setHoveredListId={setHoveredListId}
                todayHidden={todayHidden}
                setTodayHidden={setTodayHidden}
                showCreateList={showCreateList}
                setShowCreateList={setShowCreateList}
                newListName={newListName}
                setNewListName={setNewListName}
                newListColor={newListColor}
                setNewListColor={setNewListColor}
                editingListId={editingListId}
                editListName={editListName}
                setEditListName={setEditListName}
                editListColor={editListColor}
                setEditListColor={setEditListColor}
                selectingTasksForListId={selectingTasksForListId}
                selectedTasksForList={selectedTasksForList}
                setListToDeleteId={deleteListById}
                createListMutation={createListMutation}
                deleteListMutation={deleteListMutation}
                clearListFilter={clearListFilter}
                handleListSelect={handleListSelect}
                startSelectingTasks={startSelectingTasks}
                confirmAddTasksToList={confirmAddTasksToList}
                cancelSelectingTasks={cancelSelectingTasks}
                startEditList={startEditList}
                cancelEditList={cancelEditList}
                submitEditList={submitEditList}
                handleToggleDefault={handleToggleDefault}
                handleReorderLists={handleReorderLists}
                commitReorderLists={commitReorderLists}
                onShareList={(list) => setShareListTarget(list)}
                handleCreateSmartList={handleCreateSmartList}
                startChipLongPress={startChipLongPress}
                cancelChipLongPress={cancelChipLongPress}
                openListActions={setActionSheetListId}
              />
              </div>
              )}

              {!showAddTaskForm && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.6 }}
                  // Desktop seulement : sur mobile, recherche et tri sont dans l'en-tête.
                  className="hidden md:flex flex-col md:flex-row justify-between items-stretch md:items-start mb-3 sm:mb-8 gap-6"
                >
                  <div className="flex-1 w-full" data-tutorial-id="tasks-filter" data-guide-id="perso-tasks-filter">
                    <TaskFilter
                      onFilterChange={handleFilterChange}
                      currentFilter={filter}
                      sortDirection={sortDirection}
                      onToggleSortDirection={toggleSortDirection}
                      showCompleted={showCompleted}
                      onShowCompletedChange={handleShowCompletedChange}
                      searchTerm={searchTerm}
                      onSearchTermChange={setSearchTerm}
                      selectedCategories={selectedCategories}
                      onSelectedCategoriesChange={setSelectedCategories}
                    />
                  </div>
                  {!showCompleted && (
                    <motion.button
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => setShowAddTaskForm(true)}
                      data-tutorial-id="tasks-create-button"
                      data-guide-id="perso-tasks-new"
                      className="hidden md:flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg font-bold text-[rgb(var(--color-accent-solid-foreground))] shadow-lg shadow-blue-500/25 transform transition-all hover:scale-105 active:scale-95 bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] "
                      aria-label={t('actions.newTaskAria')}
                    >
                      <Plus size={20} />
                      <span>{t('actions.newTask')}</span>
                    </motion.button>
                  )}
                </motion.div>
              )}

              {/* Ce qui réduit la liste, dit à l'écran (#35) — cf. ActiveFiltersRow.
                  Vue Liste sur desktop : rendue au bout de la rangée Favoris /
                  Terminées (cf. `activeFilters` passé à TaskTable), pas ici. */}
              {!showAddTaskForm && (
                <>
                <div className={hiddenWhileSearching}><ActiveQuickFilterChip /></div>
                <ActiveFiltersRow
                  {...activeFiltersProps}
                  listInBar={!showCompleted}
                  className={`${hiddenWhileSearchingFlex} ${tasksView === 'board' || selectingTasksForListId ? '' : 'md:hidden'}`}
                />
                </>
              )}

              <CreateTaskModal isOpen={showAddTaskForm} setOpen={setShowAddTaskForm} />
            
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={enterDelay(isMobile, 0.7)}
                data-tutorial-id="tasks-list"
                className={listClass}
              >
                {isTasksLoading && tasks.length === 0 ? (
                  <TaskListSkeleton count={6} />
                ) : tasksView === 'board' && !selectingTasksForListId ? (
                  <React.Suspense fallback={<TaskListSkeleton count={6} />}>
                    <TaskBoard tasks={filteredTasks} />
                  </React.Suspense>
                ) : (
                <TaskTable
                  tasks={filteredTasks}
                  onShowCompletedChange={handleShowCompletedChange}
                  sortField={filter}
                  sortDirection={sortDirection}
                  onSortDirectionChange={handleSortDirectionChange}
                  showCompleted={showCompleted}
                  selectedTaskId={selectedTaskId}
                  onTaskModalClose={() => setSelectedTaskId(null)}
                  addToListMode={!!selectingTasksForListId}
                  selectedForListIds={selectedTasksForList}
                  onToggleTaskForList={toggleTaskForList}
                  // Mobile : la barre de pastilles ne s'ouvre plus par « + d'options »
                  // (retiré) — ses cinq entrées sont les suggestions de
                  // MobileTaskSearch. `md:flex` la garde intacte sur desktop.
                  showQuickFilters={false}
                  searchTerm={searchTerm}
                  listFilterActive={!!selectedListId}
                  {...archiveProps}
                  quickFiltersTrailing={<ActiveFiltersRow {...activeFiltersProps} className="!mb-0" />}
                />
                )}
              </motion.div>
            </div>
          </motion.div>

          <AnimatePresence>
            {!summaryAtBottom && (
              <motion.div 
                initial={{ x: 20, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 20, opacity: 0 }}
                transition={{ delay: 0.5 }}
                className="xl:col-span-1 hidden xl:block"
              >
                <TasksSummary 
                  onTogglePosition={handleToggleSummaryPosition}
                  isBottomPosition={false}
                />
              </motion.div>
            )}
          </AnimatePresence>
          
          <motion.div 
            initial={{ x: 20, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ delay: 0.5 }}
            // Masque sous 768 px : la legende des categories poussait la liste
            // vers le bas pour une information de second plan. Son engrenage
            // (reglages de couleurs) est repris dans l'en-tete mobile.
            className="xl:col-span-1 hidden md:block xl:hidden"
          >
            <TasksSummary />
          </motion.div>
        </div>
        
        <AnimatePresence>
          {summaryAtBottom && (
            <motion.div 
              ref={bottomSummaryRef}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              transition={{ duration: 0.3 }}
              className="mt-8 hidden xl:block"
            >
              <TasksSummary 
                onTogglePosition={handleToggleSummaryPosition}
                isBottomPosition={true}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      </FocusTaskContext.Provider>

      {/* Menu d'actions de liste (mobile) — appui long sur une chip */}
      <ListActionsSheet
        list={lists.find(l => l.id === actionSheetListId) ?? null}
        colorOptions={colorOptions}
        resolveListColor={resolveListColor}
        onClose={() => setActionSheetListId(null)}
        onRename={(list) => startEditList(list)}
        onToggleDefault={handleToggleDefault}
        onDelete={(list) => deleteListById(list.id)}
        onPickColor={(list, colorValue) => updateListMutation.mutate({ id: list.id, updates: { color: colorValue } })}
        onShare={(list) => setShareListTarget(list)}
      />

      {/* Partage de liste — bottom-sheet avec sélecteur d'ami */}
      {/* C-117 · paresseuse : hors du chunk `TasksPage` tant qu'on ne partage rien */}
      {shareSheetMounted && (
        <React.Suspense fallback={null}>
          <ShareListSheet
            list={shareListTarget}
            tasks={tasks}
            onClose={() => setShareListTarget(null)}
          />
        </React.Suspense>
      )}

      {/* Tutoriel page Tâches — variante adaptée au viewport */}
      {/* accentColor en bleu foncé : #3B82F6 ne passait pas le contraste AA (3.7:1) avec le texte blanc du bouton "Suivant" */}
      <PageTutorial
        steps={tutorialSteps}
        isOpen={tutorial.isOpen}
        onClose={tutorial.close}
        accentColor="#1F6FEB"
      />
    </motion.div>
  );
};

export default TasksPage;
