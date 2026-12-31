// Barre d'accès rapide aux listes de TasksPage (chips + drag-reorder + édition
// inline + smart lists + sélection de tâches) — extraite verbatim, prop-driven.
import React from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import { X, Plus, Pencil, Trash2, Sparkles, Pin, PinOff, Share2, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import SmartListMenu from '@/components/SmartListMenu';
import CreateListForm from './CreateListForm';
import CreateListSheet from './CreateListSheet';
import { enterDelay } from './enter-delay';
import TodayListChip from './TodayListChip';
import type { SmartRulePreset, TaskList } from '@/modules/lists';
import { VIRTUAL_TODAY_ID } from './task-page-filter';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';
import { chipMenuKeyProps } from './useChipLongPress';

interface ColorOption { value: string; color: string; nameKey: KeyOf<'tasks'> }

interface TaskListsBarProps {
  lists: TaskList[];
  orderedLists: TaskList[];
  tasksCountByListId: Map<string, number>;
  isMobile: boolean;
  colorOptions: ColorOption[];
  resolveListColor: (color: string) => string;
  chipLongPressFired: React.RefObject<boolean>;
  selectedListId: string | null;
  setSelectedListId: React.Dispatch<React.SetStateAction<string | null>>;
  hoveredListId: string | null;
  setHoveredListId: React.Dispatch<React.SetStateAction<string | null>>;
  todayHidden: boolean;
  setTodayHidden: (hidden: boolean) => void;
  showCreateList: boolean;
  setShowCreateList: React.Dispatch<React.SetStateAction<boolean>>;
  newListName: string;
  setNewListName: React.Dispatch<React.SetStateAction<string>>;
  newListColor: string;
  setNewListColor: React.Dispatch<React.SetStateAction<string>>;
  editingListId: string | null;
  editListName: string;
  setEditListName: React.Dispatch<React.SetStateAction<string>>;
  editListColor: string;
  setEditListColor: React.Dispatch<React.SetStateAction<string>>;
  selectingTasksForListId: string | null;
  selectedTasksForList: string[];
  /** Déclenche la suppression (directe + toast « Annuler ») de la liste. */
  setListToDeleteId: (listId: string) => void;
  /**
   * Contrats STRUCTURELS, pas les types des hooks perso : l'onglet Tâches du
   * mode entreprise pilote la même barre avec ses listes d'organisation
   * (mig. 203, `@/modules/team-lists`).
   */
  createListMutation: { mutate(input: { name: string; color: string }, options?: { onSuccess?: () => void }): void };
  deleteListMutation: { mutate(listId: string): void };
  clearListFilter: () => void;
  handleListSelect: (listId: string) => void;
  startSelectingTasks: (listId: string) => void;
  confirmAddTasksToList: () => void;
  cancelSelectingTasks: () => void;
  startEditList: (list: { id: string; name: string; color: string }) => void;
  cancelEditList: () => void;
  submitEditList: () => void;
  handleToggleDefault: (list: TaskList) => void;
  handleReorderLists: (newOrder: TaskList[]) => void;
  /** Persiste l'ordre courant côté backend — appelé une seule fois au drag-end. */
  commitReorderLists: () => void;
  handleCreateSmartList: (presetKey: SmartRulePreset) => void;
  startChipLongPress: (listId: string) => void;
  cancelChipLongPress: () => void;
  /** Chemin clavier du menu d'actions d'une liste (mobile), sans appui long : `chipMenuKeyProps`. */
  openListActions?: (listId: string) => void;
  /** Dans un panneau de filtres : resserrée, sans animation d'apparition. */
  embedded?: boolean;
  /**
   * Ouvre le partage de la liste (bottom-sheet ShareListSheet). Absent = pas
   * de bouton : une liste d'entreprise est déjà partagée par toute l'organisation.
   */
  onShareList?: (list: TaskList) => void;
}

interface ListActionsMenuProps {
  list: TaskList;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  visible: boolean;
  isSelected: boolean;
  onAdd: (listId: string) => void;
  onRename: (list: TaskList) => void;
  onTogglePin: (list: TaskList) => void;
  onShare?: (list: TaskList) => void;
  onDelete: (listId: string) => void;
}

/** Menu « ⋯ » d'une liste (desktop) : Ajouter, Renommer, Épingler, Partager, Supprimer. */
const ListActionsMenu: React.FC<ListActionsMenuProps> = ({
  list, open, onOpenChange, visible, isSelected, onAdd, onRename, onTogglePin, onShare, onDelete,
}) => {
  const { t } = useT('tasks');
  return (
        <DropdownMenu open={open} onOpenChange={onOpenChange}>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={t('lists.actionsAria', { list: list.name })}
              className={`absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md transition-opacity ${
                visible ? 'opacity-100' : 'opacity-0 pointer-events-none focus-visible:opacity-100 focus-visible:pointer-events-auto'
              } ${isSelected ? 'text-[rgb(var(--color-accent-solid-foreground))] hover:bg-white/20' : 'text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'}`}
            >
              <MoreHorizontal size={16} aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {list.type !== 'smart' && (
              <DropdownMenuItem onClick={() => onAdd(list.id)}>
                <Plus aria-hidden="true" /> {t('lists.menuAdd')}
              </DropdownMenuItem>
            )}
            {list.type !== 'smart' && (
              <DropdownMenuItem onClick={() => onRename(list)}>
                <Pencil aria-hidden="true" /> {t('lists.menuRename')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => onTogglePin(list)}>
              {list.isDefault ? <PinOff aria-hidden="true" /> : <Pin aria-hidden="true" />}
              {' '}{list.isDefault ? t('lists.menuUnpin') : t('lists.menuPin')}
            </DropdownMenuItem>
            {list.type !== 'smart' && onShare && (
              <DropdownMenuItem onClick={() => onShare(list)}>
                <Share2 aria-hidden="true" /> {t('lists.menuShare')}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => onDelete(list.id)}>
              <Trash2 className="!text-red-500" aria-hidden="true" /> {t('lists.menuDelete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
  );
};

/** Sur la page, ou dans un panneau de filtres (`embedded`) : resserrée, sans animation. */
const PAGE_LOOK = { initial: { opacity: 0, y: 10 }, root: 'mb-2 sm:mb-8', block: 'mb-1 sm:mb-2', row: 'gap-2 sm:gap-3 sm:pt-3 -mx-gutter px-gutter sm:mx-0 sm:px-0', animateAdd: true };
const EMBEDDED_LOOK = { initial: false as const, root: undefined, block: undefined, row: 'gap-1.5 sm:pt-1.5', animateAdd: false };

const TaskListsBar: React.FC<TaskListsBarProps> = ({
  lists, orderedLists, tasksCountByListId, isMobile, colorOptions, resolveListColor,
  chipLongPressFired,
  selectedListId, setSelectedListId, hoveredListId, setHoveredListId,
  todayHidden, setTodayHidden,
  showCreateList, setShowCreateList, newListName, setNewListName, newListColor, setNewListColor,
  editingListId, editListName, setEditListName, editListColor, setEditListColor,
  selectingTasksForListId, selectedTasksForList, setListToDeleteId,
  createListMutation, deleteListMutation,
  clearListFilter, handleListSelect, startSelectingTasks, confirmAddTasksToList, cancelSelectingTasks,
  startEditList, cancelEditList, submitEditList, handleToggleDefault, handleReorderLists, commitReorderLists,
  handleCreateSmartList, startChipLongPress, cancelChipLongPress, openListActions, embedded = false, onShareList,
}) => {
  const look = embedded ? EMBEDDED_LOOK : PAGE_LOOK;
  const { t, tp } = useT('tasks');
  // Liste dont le menu « ⋯ » est ouvert : garde l'icône visible quand la
  // souris quitte la pastille pour aller dans le menu (rendu en portail).
  const [menuListId, setMenuListId] = React.useState<string | null>(null);

  // Une seule création, deux emplacements (desktop inline, mobile empilé) :
  // les deux formulaires partagent ces gestes plutôt que d'en recopier un.
  const submitNewList = () => {
    createListMutation.mutate({ name: newListName.trim(), color: newListColor }, {
      onSuccess: () => {
        setNewListName('');
        setNewListColor('blue');
        setShowCreateList(false);
      },
    });
  };
  const cancelNewList = () => { setShowCreateList(false); setNewListName(''); };

  return (
                <motion.div
                  initial={look.initial}
                  animate={{ opacity: 1, y: 0 }}
                  transition={enterDelay(isMobile, 0.5)}
                  className={look.root}
                  data-tutorial-id="tasks-lists"
                >
                  <div className={look.block}>
                    {/* Libellé court « Listes » partout, sans marge sous le titre : le
                        `pt-*` des chips suffit. */}
                    {/* Maquette 142 : sur mobile, le titre « Listes »
                        et son « + » coûtaient une rangée de 60 px au-dessus des
                        pastilles. Le titre reste pour les lecteurs d'écran, le
                        « + » devient la dernière pastille de la rangée. */}
                    <div className="flex items-center justify-between">
                      <h2 className="sr-only sm:not-sr-only text-label sm:text-sm font-semibold text-slate-700 dark:text-slate-300">
                        {t('lists.sectionTitleShort')}
                      </h2>
                    </div>

                    {/* `pt-*` réserve l'espace des boutons +/corbeille de la
                        chip « Aujourd'hui » (en `-top-*`, ligne plus bas) —
                        nécessaire sur mobile AUSSI : `selectedListId ===
                        VIRTUAL_TODAY_ID` (ligne plus bas) les révèle aussi
                        bien au TAP qu'au survol, et ce conteneur est en
                        `overflow-x-auto` — qui, sans `overflow-y` explicite,
                        calcule l'axe Y en `auto` lui aussi (règle CSS :
                        "visible" ne peut pas cohabiter avec un axe
                        non-visible). Les deux valeurs (`pt-2` ici et
                        `-top-2` plus bas) DOIVENT rester égales en valeur
                        absolue : un `pt-2` avec des boutons à `-top-4`
                        (l'ancien réglage) les rognerait à nouveau, invisibles
                        plutôt que juste discrets — c'est le bug qui a motivé
                        `pt-8` avant que le couple ne soit réduit de moitié
                        (gap « Liste » → chips jugé trop grand). */}
                    {/* 🔴 `overflow-y-hidden` + `pb-1` : la zone tactile de 44 px
                        débordait de 4 px, la rangée défilait en Y et volait le geste à la page. */}
                    <div className={`flex sm:flex-wrap -mt-1.5 -mb-2.5 pt-3.5 pb-3.5 sm:my-0 sm:pb-0 overscroll-x-contain overflow-x-auto overflow-y-hidden sm:overflow-visible ${look.row} [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [mask-image:linear-gradient(to_right,black_calc(100%-16px),transparent)] sm:[mask-image:none]`}>
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => {
                          clearListFilter();
                        }}
                        // Chip Spotify (docs/MOBILE.md § Chips de filtre) — MOBILE
                        // UNIQUEMENT : pilule pleine, sans bordure. `h-9` réduit
                        // : 44px de haut faisait une pilule
                        // disproportionnée une fois pleine au lieu de bordée —
                        // Spotify tourne autour de 36-40px.
                        // Desktop (sm+) : forme d'origine inchangée (rounded-lg,
                        // bordure, shadow-sm) — jamais migrée sur le pattern Spotify.
                        className={`shrink-0 whitespace-nowrap inline-flex items-center justify-center px-3.5 h-9 sm:h-auto sm:py-2 ${TAP_AREA_44_Y} rounded-full sm:rounded-lg text-label sm:text-sm font-medium transition-all sm:shadow-sm sm:border ${
                          !selectedListId
                            ? 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))] sm:bg-[rgb(var(--color-accent-solid))] sm:text-[rgb(var(--color-accent-solid-foreground))] sm:border-[rgb(var(--color-accent-solid))] sm:shadow-md'
                            : 'bg-[rgb(var(--color-chip-page))] sm:bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-primary))] sm:text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] sm:border-[rgb(var(--color-border))]'
                        }`}
                      >
                        <span className="hidden sm:inline">{t('filters.allTasks')}</span>
                        <span className="sm:hidden">{t('filters.all')}</span>
                      </motion.button>

                      {!todayHidden && (
                        <TodayListChip
                          revealed={hoveredListId === VIRTUAL_TODAY_ID || selectedListId === VIRTUAL_TODAY_ID}
                          selected={selectedListId === VIRTUAL_TODAY_ID}
                          count={tasksCountByListId.get(VIRTUAL_TODAY_ID) ?? 0}
                          onHoverChange={(on) => setHoveredListId(on ? VIRTUAL_TODAY_ID : null)}
                          onToggle={() => setSelectedListId(selectedListId === VIRTUAL_TODAY_ID ? null : VIRTUAL_TODAY_ID)}
                          onAddTasks={() => startSelectingTasks(VIRTUAL_TODAY_ID)}
                          onHide={() => setTodayHidden(true)}
                        />
                      )}

                      {/* Drag-to-reorder : Reorder.Group rend un div inline (className="contents")
                          pour ne pas casser la layout flex parente.
                          IMPORTANT : on passe `orderedLists` (state local) au lieu de `lists`
                          (React Query). Sans ça, après onReorder() Reorder voit toujours
                          l'ancien ordre et l'item snap-back à sa position d'origine. */}
                      <Reorder.Group
                        as="div"
                        axis="x"
                        values={orderedLists}
                        onReorder={handleReorderLists}
                        className="contents"
                      >
                      {orderedLists.map((list) => {
                        const isSelected = selectedListId === list.id;
                        const isEditing = editingListId === list.id;
                        const isHovered = hoveredListId === list.id;
                        // Boutons flottants = desktop uniquement (hover). Sur mobile,
                        // l'appui long ouvre ListActionsSheet (cibles ≥ 44 px).
                        const showActions = (isHovered || menuListId === list.id) && !isEditing && !isMobile;

                        return (
                          <Reorder.Item
                            as="div"
                            value={list}
                            key={list.id}
                            // Drag désactivé :
                            //   - pendant l'édition (sinon les inputs reçoivent les pointer events),
                            //   - sur mobile (la barre de chips a overflow-x-auto, donc swipe horizontal
                            //     = scroll attendu ; drag-to-reorder rentrerait en conflit avec le scroll).
                            // En usage desktop, framer-motion distingue click (mouvement < 4px) du drag.
                            drag={isEditing || isMobile ? false : 'x'}
                            dragDirectionLock
                            onDragEnd={commitReorderLists}
                            whileDrag={{ scale: 1.05, zIndex: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.18)' }}
                            className={`relative shrink-0 ${isMobile ? '' : 'cursor-grab active:cursor-grabbing'}`}
                            // ❌ Pas de `pan-y` sur mobile : il bloquait le glissé horizontal
                            // de la rangée (0 px depuis une liste, mesuré).
                            style={isMobile ? undefined : { touchAction: 'pan-y' }}
                            onMouseEnter={() => setHoveredListId(list.id)}
                            onMouseLeave={() => setHoveredListId(null)}
                          >
                            {isEditing ? (
                              <form
                                onSubmit={(e) => { e.preventDefault(); submitEditList(); }}
                                className="flex items-center gap-2"
                              >
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    if (e.shiftKey) {
                                      e.currentTarget.nextElementSibling?.dispatchEvent(new MouseEvent('click'));
                                      return;
                                    }
                                    const idx = colorOptions.findIndex(c => c.value === editListColor);
                                    setEditListColor(colorOptions[(idx + 1) % colorOptions.length].value);
                                  }}
                                  className="w-5 h-5 rounded-full border-2 border-white dark:border-slate-700 shadow-sm shrink-0 transition-transform hover:scale-110"
                                  style={{ backgroundColor: resolveListColor(editListColor) }}
                                  title={t('lists.colorCycleTitle')}
                                />
                                <input
                                  type="color"
                                  value={resolveListColor(editListColor)}
                                  onChange={(e) => setEditListColor(e.target.value)}
                                  className="sr-only"
                                  aria-label={t('lists.customColorAria')}
                                  tabIndex={-1}
                                />
                                <input
                                  autoFocus
                                  type="text"
                                  value={editListName}
                                  onChange={(e) => setEditListName(e.target.value)}
                                  /* size adapte la largeur au contenu (en caractères) :
                                     +2 pour un peu de marge, min 6 pour les noms courts.
                                     field-sizing:content (Chrome 123+) fait la même chose
                                     nativement sans JS ; size sert de fallback universel. */
                                  size={Math.max(editListName.length + 2, 6)}
                                  className="px-2 py-1 text-sm rounded-lg border focus:outline-none focus:ring-2 focus:ring-blue-500 min-w-0"
                                  style={{
                                    backgroundColor: 'rgb(var(--color-surface))',
                                    borderColor: 'rgb(var(--color-border))',
                                    color: 'rgb(var(--color-text-primary))',
                                    fieldSizing: 'content',
                                  } as React.CSSProperties}
                                  onKeyDown={(e) => { if (e.key === 'Escape') cancelEditList(); }}
                                />
                                <button
                                  type="submit"
                                  disabled={!editListName.trim()}
                                  className="px-2 py-1 text-xs rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] font-medium disabled:opacity-40 transition-all"
                                >
                                  OK
                                </button>
                                <button
                                  type="button"
                                  onClick={cancelEditList}
                                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                                >
                                  <X size={12} />
                                </button>
                              </form>
                            ) : (
                              <button
                                onClick={() => {
                                  // Si un appui long vient d'ouvrir le menu d'actions,
                                  // on n'enchaîne pas sur la sélection de la liste.
                                  if (chipLongPressFired.current) { chipLongPressFired.current = false; return; }
                                  handleListSelect(list.id);
                                }}
                                onPointerDown={() => startChipLongPress(list.id)}
                                onPointerUp={cancelChipLongPress}
                                onPointerCancel={cancelChipLongPress}
                                onPointerLeave={cancelChipLongPress}
                                onContextMenu={(e) => { if (isMobile) e.preventDefault(); }}
                                {...chipMenuKeyProps(isMobile ? openListActions : undefined, cancelChipLongPress, list.id)}
                                // Chip Spotify — MOBILE UNIQUEMENT : pilule pleine
                                // sans bordure. La pastille de couleur de la liste
                                // (juste en dessous) reste — seule exception au
                                // remplacement, demandée explicitement.
                                // Desktop (sm+) : forme d'origine inchangée
                                // (rounded-lg, bordure, shadow-sm).
                                className={`flex items-center gap-1.5 px-3.5 h-9 sm:h-auto sm:py-2 ${TAP_AREA_44_Y} rounded-full sm:rounded-lg ${showActions ? 'sm:pr-8' : ''} text-label sm:text-sm font-medium transition-all sm:shadow-sm sm:border ${
                                  isSelected
                                    ? 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))] sm:bg-[rgb(var(--color-accent-solid))] sm:text-[rgb(var(--color-accent-solid-foreground))] sm:border-[rgb(var(--color-accent-solid))] sm:shadow-md'
                                    : 'bg-[rgb(var(--color-chip-page))] sm:bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-primary))] sm:text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] sm:border-[rgb(var(--color-border))]'
                                }`}
                              >
                                {/* Indicateur visuel : pastille couleur, ou icône Sparkles si smart */}
                                {list.type === 'smart' ? (
                                  <>
                                    {/* Maquette 143 : sur mobile, le point de couleur suffit. */}
                                    <Sparkles size={13} className="hidden sm:block" style={{ color: isSelected ? 'currentColor' : resolveListColor(list.color) }} />
                                    <div className="sm:hidden w-3 h-3 rounded-full" style={{ backgroundColor: resolveListColor(list.color) }} />
                                  </>
                                ) : (
                                  <div className="w-3 h-3 rounded-full" style={{ backgroundColor: resolveListColor(list.color) }} />
                                )}
                                <span>{list.name}</span>
                                {/* Icône Pin si liste par défaut */}
                                {list.isDefault && (
                                  <Pin
                                    size={11}
                                    fill="currentColor"
                                    // Maquette 143 : punaise ambre retirée sur
                                    // mobile (l'épinglage reste dans l'appui long).
                                    className={`hidden sm:block ${isSelected ? 'opacity-80' : 'text-amber-500'}`}
                                  />
                                )}
                                {/* Compte masqué sur mobile (souci d'espace). */}
                                <span className="hidden sm:inline text-xs opacity-60 ml-1">
                                  {tasksCountByListId.get(list.id) ?? 0}
                                </span>
                                {isSelected && (
                                  <div>
                                    <X size={14} className="ml-1 hover:text-red-200" />
                                  </div>
                                )}
                              </button>
                            )}
                            {/* Menu d'actions (desktop) : « ⋯ » révélé au survol de la
                                liste, posé dans la pastille après le compte ; l'espace
                                s'ouvre (`sm:pr-8`) au survol seulement : hors survol, la pastille garde sa taille. */}
                            {!isEditing && !isMobile && (
                              <ListActionsMenu
                                list={list}
                                open={menuListId === list.id}
                                onOpenChange={(open) => setMenuListId(open ? list.id : null)}
                                visible={showActions}
                                isSelected={isSelected}
                                onAdd={startSelectingTasks}
                                onRename={startEditList}
                                onTogglePin={handleToggleDefault}
                                onShare={onShareList}
                                onDelete={setListToDeleteId}
                              />
                            )}
                          </Reorder.Item>
                        );
                      })}
                      </Reorder.Group>

                      {/* Bouton "ajouter une smart list" — toujours visible quand pas en édition.
                          Le menu affiche : (1) la chip "Aujourd'hui" (toggle show/hide),
                          (2) la liste épinglée par défaut (révocable = unpin),
                          (3) les smart presets (révocables = suppression définitive). */}
                      {!showCreateList && (
                        <SmartListMenu
                          existingSmartLists={lists.filter(l => l.type === 'smart')}
                          onSelect={handleCreateSmartList}
                          onRevokeSmart={(list) => {
                            // Désélectionne si on supprime la liste actuellement filtrée
                            if (selectedListId === list.id) setSelectedListId(null);
                            deleteListMutation.mutate(list.id);
                          }}
                          defaultList={lists.find(l => l.isDefault) ?? null}
                          onRevokeDefault={(list) => handleToggleDefault(list)}
                          todayHidden={todayHidden}
                          onToggleToday={() => setTodayHidden(!todayHidden)}
                          todayCount={tasksCountByListId.get(VIRTUAL_TODAY_ID) ?? 0}
                        />
                      )}

                      {/* Maquette 142 : « + » de nouvelle liste, dernière pastille
                          sur mobile (il vivait à côté du titre « Listes »). */}
                      {!showCreateList && (
                        <button
                          type="button"
                          onClick={() => setShowCreateList(true)}
                          aria-label={t('lists.newList')}
                          // `w-11` : 44 px de LARGE réels (36 × 44 mesurés en CI le
                          // Pas `TAP_AREA_44` : dernière pastille d'une
                          // rangée défilante, son débord horizontal chevaucherait la
                          // voisine et serait rogné par le conteneur (tap-area.ts).
                          className={`sm:hidden shrink-0 inline-flex items-center justify-center h-9 w-11 ${TAP_AREA_44_Y} rounded-full bg-[rgb(var(--color-chip-page))] text-[rgb(var(--color-text-primary))] active:bg-[rgb(var(--color-hover))]`}
                        >
                          <Plus size={18} aria-hidden="true" />
                        </button>
                      )}

                      {/* Bouton + nouvelle liste — desktop uniquement inline dans le scroll */}
                      <div className="hidden sm:contents">
                        <AnimatePresence mode="wait" initial={look.animateAdd}>
                          {!showCreateList ? (
                            <motion.button
                              key="add-btn"
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              type="button"
                              onClick={() => setShowCreateList(true)}
                              data-guide-id="task-lists-new"
                              // Nom explicite : la bascule de vue Liste / Tableau
                              // porte AUSSI un bouton « Liste » depuis le
                              // . Deux commandes au même nom, l'une qui
                              // crée et l'autre qui change de vue, se confondent
                              // au lecteur d'écran. « Liste » reste dans le nom
                              // (WCAG 2.5.3, l'étiquette visible dans le nom).
                              aria-label={t('lists.manualListTitle')}
                              className="inline-flex shrink-0 items-center gap-1.5 min-h-touch sm:min-h-0 sm:h-9 px-3 rounded-lg border-2 border-dashed border-[rgb(var(--color-border))] bg-transparent text-sm font-medium text-slate-500 dark:text-slate-400 hover:border-[rgb(var(--color-border-strong))] hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-all"
                              title={t('lists.manualListTitle')}
                            >
                              <Plus size={16} /> {t('lists.chipLabel')}
                            </motion.button>
                          ) : (
                            <CreateListForm
                              key="add-form"
                              variant="inline"
                              name={newListName}
                              onNameChange={setNewListName}
                              color={newListColor}
                              onColorChange={setNewListColor}
                              colorOptions={colorOptions}
                              resolveColor={resolveListColor}
                              onSubmit={submitNewList}
                              onCancel={cancelNewList}
                            />
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    {/* Nouvelle liste — mobile (déclenché par l'icône + dans l'en-tête) :
                        une feuille du bas, pas un formulaire poussé sous l'en-tête. Même
                        geste que les autres confirmations/créations mobiles de l'app. */}
                    <CreateListSheet
                      isOpen={showCreateList}
                      onClose={cancelNewList}
                      name={newListName}
                      onNameChange={setNewListName}
                      color={newListColor}
                      onColorChange={setNewListColor}
                      colorOptions={colorOptions}
                      resolveColor={resolveListColor}
                      onSubmit={submitNewList}
                    />

                    <AnimatePresence>
                      {selectingTasksForListId && (
                        <motion.div
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -8 }}
                          className="m-paper mt-3 flex items-center gap-3 px-6 py-5 rounded-lg max-md:mt-1 max-md:gap-2 max-md:rounded-2xl max-md:border-0 max-md:py-2.5 max-md:pl-4 max-md:pr-1.5 bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-[rgb(var(--color-accent-solid))]"
                        >
                          <span className="text-sm text-blue-700 dark:text-blue-300 max-md:text-[rgb(var(--color-text-primary))] font-medium flex-1">
                            {selectedTasksForList.length === 0
                              ? selectingTasksForListId === VIRTUAL_TODAY_ID
                                ? t('lists.selectPromptToday')
                                : t('lists.selectPromptList', { list: lists.find(l => l.id === selectingTasksForListId)?.name ?? '' })
                              : tp('lists.selected', selectedTasksForList.length)}
                          </span>
                          <button
                            onClick={confirmAddTasksToList}
                            disabled={selectedTasksForList.length === 0}
                            className="px-5 py-2.5 max-md:min-h-touch max-md:rounded-full text-sm rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] font-semibold disabled:opacity-40 transition-all"
                          >
                            {t('lists.validate')}
                          </button>
                          <button
                            onClick={cancelSelectingTasks} aria-label={t('lists.cancel')}
                            className="p-2 max-md:flex max-md:size-11 max-md:items-center max-md:justify-center rounded text-blue-500 hover:text-blue-700 dark:hover:text-blue-300 transition-colors"
                          >
                            <X size={20} />
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>

                  </div>
                </motion.div>
  );
};

export default TaskListsBar;
