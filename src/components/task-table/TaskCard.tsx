// task-table/TaskCard : carte tâche mobile mémoïsée. Identité stable au niveau module (pas de `useMotionValue` recréé), pilotée par props, aucune logique métier.
import React, { useState, useEffect, useRef } from "react";
import { motion, useMotionValue, useMotionValueEvent, useTransform, animate, type MotionValue } from "framer-motion";
import TaskContextMenu from "./TaskContextMenu";
import { haptic } from "@/components/mobile/mobile-motion";
import { openWithHero } from "@/lib/view-nav";
import { Bookmark, MoreHorizontal, ListChecks, Hourglass, CheckCircle2 } from "lucide-react";
import { CheckDot, TouchTarget } from "@/components/mobile";
import TaskActionsSheet from "./TaskActionsSheet";
import { archiveHandler } from "./archive-action";
import CollaboratorAvatars from "@/components/CollaboratorAvatars";
import { useCategoryLookup } from "@/modules/categories";
import { Task } from "@/modules/tasks";
import { Friend } from "@/modules/friends";
import { formatDeadlineSmart, formatDuration, formatLate } from "./helpers";
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import { useT } from '@/i18n/useT';
import { isTaskOverdue } from './helpers';
import { dayBlock, type SectionKey } from './mobile-sections';
import TaskStateBadges from './TaskStateBadges';

interface TaskCardProps {
  task: Task;
  addToListMode: boolean;
  /** Cf. `list.tsx` : même rendu pour deux modes, pas le même nom (C-55). */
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
  /** true pour la 1ʳᵉ carte de la liste — déclenche le hint de swipe animé (1× / device). */
  isFirst?: boolean;
  /** Le jour où la ligne est rangée : la méta ne le répète pas, le fond en prend la teinte. */
  section?: SectionKey;
  /** Filet au-dessus de la ligne (toutes sauf la première d'une section). */
  separated?: boolean;
  /** Dernière du bloc de son jour. */
  last?: boolean;
}

/** Contenu de la ligne : le filet part du titre, pas de la case. */
function contentClass(selecting: boolean, separated: boolean): string {
  return `flex min-w-0 flex-1 items-center gap-2 ${selecting ? 'pr-gutter' : 'pr-1.5'} ${separated ? 'border-t border-[var(--row-line,rgb(var(--color-border-muted)))]' : ''}`;
}

const TaskCardInner = React.forwardRef<HTMLDivElement, TaskCardProps>(({
  task,
  addToListMode,
  selectionKind = 'list',
  selectedForListIds,
  onToggleTaskForList,
  onToggleComplete,
  onToggleBookmark,
  onOpenCollaborator,
  onSelectTask,
  onAddToList,
  onDeleteTask,
  onScheduleTask,
  onSnooze,
  onArchive,
  collaboratorsByTask,
  pendingCollaboratorTaskIds,
  friends,
  isFirst = false,
  section,
  separated = false,
  last = false,
}: TaskCardProps, ref) => {
  // Lookup catégorie via hook React Query — re-render automatique quand
  // les catégories Supabase finissent de charger (asynchrone en prod).
  const getCategoryById = useCategoryLookup();
  const category = getCategoryById(task.category);
  // Gris neutre pour une catégorie manquante ou pas encore chargée.
  const categoryColor = category?.color || NO_CATEGORY_COLOR;

  const { t } = useT('tasks');
  const archive = archiveHandler(task, onArchive);
  const [actionsVisible, setActionsVisible] = useState(false);
  // Point 13 : l'appui long ouvre le menu contextuel iOS, ancré sur la ligne.
  const [contextAnchor, setContextAnchor] = useState<DOMRect | null>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [isValidating, setIsValidating] = useState(false);
  const [isExiting, setIsExiting] = useState(false);

  // Swipe gestures — x must be in the SAME style object as other style props
  const x = useMotionValue(0);

  useSwipeHint(x, isFirst, addToListMode);

  const gestures = useCardGestures({
    addToListMode,
    // Point 17 : la ligne s'agrandit jusqu'à devenir la fiche (App Store).
    onOpen: () => openWithHero(rowRef.current, () => onSelectTask(task.id)),
    onOpenActions: () => setActionsVisible(true),
    onLongPress: () => {
      // Le conteneur fixe, pas la ligne glissable : elle peut être décalée
      // (indice de glissement animé, glissé en cours).
      const rect = rowRef.current?.parentElement?.getBoundingClientRect() ?? null;
      setContextAnchor(rect);
    },
    // Glissé à droite : la carte sort, puis la tâche est validée.
    onSwipeRight: () => {
      setIsValidating(true);
      setIsExiting(true);
      setTimeout(() => onToggleComplete(task.id), 300);
    },
  });
  const { cancelLongPress } = gestures;
  const block = dayBlock(section, last);

  const isOverdue = isTaskOverdue(task.deadline, task.completed);
  const surface = cardSurface(addToListMode, task.completed, selectedForListIds.includes(task.id));
  // Au repos la ligne laisse voir le fond de la page ; elle devient opaque dès
  // qu'elle glisse, pour couvrir les calques du geste dessinés derrière elle.
  const background = useTransform(x, (v) => (v === 0 ? surface.backgroundColor : 'var(--row-bg, rgb(var(--color-background)))'));

  return (
    <motion.div
      ref={ref}
      // Point d'ancrage stable pour les E2E (e2e/demo-collaboration.spec.ts) :
      // la <table> desktop reste dans le DOM en `hidden md:block`, donc un
      // sélecteur `table tbody tr` résout une ligne INVISIBLE sur mobile.
      data-testid="task-card"
      // Pas de carte autour de la tâche (arbitrage d'Axel). La ligne va d'un bord
      // à l'autre de l'écran : c'est la course du glissement.
      {...block}
      className={`relative ${block.className}`}
      layout
      animate={isExiting ? { x: '100%', opacity: 0 } : { x: 0, opacity: 1 }}
      transition={{ type: 'spring', damping: 22, stiffness: 260 }}
    >
    {/* Swipe wrapper — isolates card + reveal layers from the action row below */}
    <div className="relative overflow-hidden">
    {/* Reveal layers BEHIND the card — full size, full color */}
    {!addToListMode && <SwipeRevealLayers x={x} isValidating={isValidating} completed={task.completed} />}
    {/* Draggable card — x MotionValue merged into the single style object */}
    <motion.div
      ref={rowRef}
      drag={addToListMode ? false : 'x'}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={0.5}
      dragDirectionLock
      onDragStart={gestures.onDragStart}
      onDragEnd={(_, info) => gestures.onDragEnd(info.offset.x)}
      whileTap={addToListMode ? undefined : { scale: 0.985 }}
      transition={{ duration: 0.1 }}
      className={surface.className}
      onClick={gestures.onClick}
      onPointerDown={gestures.onPointerDown}
      onPointerUp={cancelLongPress}
      onPointerCancel={cancelLongPress}
      // C-111 et C-118 : le chemin clavier vers les actions (clic droit, `Menu`, `Shift+F10`), cf. `useCardGestures`.
      onContextMenu={gestures.onContextMenu}
      onKeyDown={gestures.onKeyDown}
      // Annonce le raccourci aux technologies d'assistance : sans lui, le
      // chemin existe mais rien ne le dit.
      aria-keyshortcuts="Shift+F10"
      style={{
        x,
        backgroundColor: background,
        minHeight: '62px',
        touchAction: 'pan-y',
      }}
    >
      {/* Checkbox */}
      <TaskCardCheckbox
        task={task}
        addToListMode={addToListMode}
        selectionKind={selectionKind}
        selected={selectedForListIds.includes(task.id)}
        onToggleForList={() => onToggleTaskForList?.(task.id)}
        onToggleComplete={() => { cancelLongPress(); onToggleComplete(task.id); }}
      />

      <div className={contentClass(addToListMode, separated)}>
      {/* Titre et méta */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 py-2">
        {/* Deux lignes au plus, jamais `truncate` : la carte est mesurée par le
            virtualiseur, et c'est au libellé qu'on distingue deux tâches. */}
        <p className={`min-w-0 text-body font-medium leading-snug line-clamp-2 text-[rgb(var(--color-text-primary))] ${task.completed ? 'line-through' : ''}`}>
          {task.name}
        </p>

        <TaskCardMeta task={task} category={addToListMode ? undefined : category} isOverdue={isOverdue} section={section} />
      </div>

      <TaskCardTrailing
        task={task}
        collaboratorIds={collaboratorsByTask.get(task.id)}
        pendingInvite={pendingCollaboratorTaskIds.has(task.id)}
        friends={friends}
      />
      {/* Le bouton d'actions tient la place de la priorité (décision d'Axel) :
          elle se lit et se règle dans la fiche. */}
      {!addToListMode && (
        <TouchTarget
          aria-label={t('card.actionsFor', { name: task.name })}
          aria-haspopup="dialog"
          onClick={(e) => { e.stopPropagation(); cancelLongPress(); setActionsVisible(true); }}
          onPointerDown={(e) => e.stopPropagation()}
          className="shrink-0 text-[rgb(var(--color-text-muted))]"
        >
          <MoreHorizontal size={20} aria-hidden="true" />
        </TouchTarget>
      )}
      </div>
    </motion.div>
    </div>

    {/* Monté seulement ouvert : 300 cartes ne paient pas 300 menus. */}
    {!addToListMode && contextAnchor && (
      <TaskContextMenu
        open
        anchor={contextAnchor}
        task={task}
        categoryName={category?.name}
        categoryColor={categoryColor}
        onClose={() => setContextAnchor(null)}
        onEdit={onSelectTask}
        onToggleComplete={onToggleComplete}
        onToggleBookmark={onToggleBookmark}
        onOpenCollaborator={onOpenCollaborator}
        onScheduleTask={() => onScheduleTask(task)}
        onAddToList={onAddToList}
        onDeleteTask={onDeleteTask}
        onArchive={archive}
      />
    )}

    {/* Feuille d'actions — design Spotify (en-tête + liste verticale icône +
        libellé), déclenchée par long-press, swipe gauche ou le bouton « ⋯ ». */}
    <TaskActionsSheet
      open={actionsVisible && !addToListMode}
      task={task}
      categoryName={category?.name}
      categoryColor={categoryColor}
      onClose={() => setActionsVisible(false)}
      onEdit={onSelectTask}
      onToggleBookmark={onToggleBookmark}
      onOpenCollaborator={onOpenCollaborator}
      onScheduleTask={() => onScheduleTask(task)}
      onAddToList={onAddToList}
      onDeleteTask={onDeleteTask}
      onSnooze={isOverdue ? onSnooze : undefined}
      onArchive={archive}
    />
  </motion.div>
  );
});
TaskCardInner.displayName = 'TaskCard';

/**
 * Hint de geste animé : UNE fois par device, sur la 1ʳᵉ carte (nudge gauche
 * « Options » puis droite « Valider »). Le drag reprend la main à tout
 * moment ; respecte prefers-reduced-motion.
 */
function useSwipeHint(x: MotionValue<number>, isFirst: boolean, addToListMode: boolean) {
  useEffect(() => {
    if (!isFirst || addToListMode) return;
    let alreadyPlayed = false;
    try { alreadyPlayed = localStorage.getItem('cosmo_swipe_hint_anim_seen') === '1'; } catch { /* ignore */ }
    if (alreadyPlayed) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // On marque comme vu dans tous les cas pour ne jamais rejouer.
    try { localStorage.setItem('cosmo_swipe_hint_anim_seen', '1'); } catch { /* ignore */ }
    if (prefersReduced) return;
    let controls: ReturnType<typeof animate> | undefined;
    const startTimer = setTimeout(() => {
      controls = animate(x, [0, -52, 0, 44, 0], {
        duration: 1.7,
        times: [0, 0.28, 0.5, 0.78, 1],
        ease: 'easeInOut',
      });
    }, 650);
    return () => {
      clearTimeout(startTimer);
      controls?.stop();
    };
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `x` est une MotionValue, stable pour la vie du composant. Seul le passage
       en mode « ajouter a une liste » sur la PREMIERE carte doit rejouer
       l indice gestuel ; dependre de `x` le relancerait a chaque frame. */
  }, [isFirst, addToListMode]);
}

/** Course (px) au-delà de laquelle le glissement déclenche son action. */
const SWIPE_THRESHOLD = 80;

/**
 * Gestes de pointeur et de clavier de la carte : appui long (500 ms) et
 * glissement ouvrent les actions sans ouvrir la tâche ; clic droit, `Menu` et
 * `Shift+F10` ouvrent les actions (C-111, C-118). Rien en mode « ajout à une
 * liste ».
 */
function useCardGestures({ addToListMode, onOpen, onOpenActions, onLongPress, onSwipeRight }: {
  addToListMode: boolean;
  onOpen: () => void;
  onOpenActions: () => void;
  /** Appui long au doigt : menu contextuel (point 13). */
  onLongPress: () => void;
  onSwipeRight: () => void;
}) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isLongPress = useRef(false);
  const isDragging = useRef(false);
  // Android émet `contextmenu` à l'appui long au doigt : sans ce garde, le
  // menu contextuel (appui long) ET la feuille (`contextmenu`) s'ouvraient.
  const lastPointerType = useRef<string>('mouse');

  const cancelLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };
  const onPointerDown = (e: React.PointerEvent) => {
    if (addToListMode) return;
    lastPointerType.current = e.pointerType;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    isLongPress.current = false;
    longPressTimer.current = setTimeout(() => {
      isLongPress.current = true;
      onLongPress();
      haptic(15);
    }, 500);
  };
  const onClick = () => {
    if (isDragging.current) {
      isDragging.current = false;
      return;
    }
    if (isLongPress.current) {
      isLongPress.current = false;
      return;
    }
    if (addToListMode) return;
    onOpen();
  };
  const onDragStart = () => {
    isDragging.current = true;
    cancelLongPress();
  };
  /** Au-delà de 80 px : à droite valide, à gauche ouvre les actions. */
  const onDragEnd = (offsetX: number) => {
    if (offsetX > SWIPE_THRESHOLD) {
      onSwipeRight();
      haptic(15);
    } else if (offsetX < -SWIPE_THRESHOLD) {
      onOpenActions();
      haptic(15);
    }
    setTimeout(() => { isDragging.current = false; }, 50);
  };
  // ═══ C-111 : LE SEUL CHEMIN CLAVIER VERS LES ACTIONS ═══
  // 🔴 Appui long, glissement et menu desktop (`hidden md:block`) sont des gestes de POINTEUR : sans ce chemin, les actions d'une tâche sont inatteignables au clavier sur mobile (WCAG 2.1.1, A). Il ouvre la feuille (clic droit ET clavier, la carte porte `tabIndex={0}`).
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if (addToListMode) return;
    if (lastPointerType.current === 'touch') return;
    cancelLongPress();
    onOpenActions();
  };
  // ═══ C-118 : SAFARI N'ÉMET PAS `contextmenu` AU CLAVIER ═══
  // 🔴 `Shift+F10` et `Menu` arrivent en `keydown` sans `contextmenu` : on lit les deux touches en `keydown`, `preventDefault` évite le menu natif là où il est synthétisé quand même.
  // ⚠️ Même garde qu'`onContextMenu` : rien en mode « ajout à une liste ».
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return;
    e.preventDefault();
    if (addToListMode) return;
    cancelLongPress();
    onOpenActions();
  };
  return { cancelLongPress, onPointerDown, onClick, onDragStart, onDragEnd, onContextMenu, onKeyDown };
}

/**
 * Classe et fond AU REPOS de la ligne glissable (en mouvement : `background`).
 */
function cardSurface(addToListMode: boolean, completed: boolean, selectedForList: boolean) {
  return {
    className: `relative flex items-stretch pl-gutter ${addToListMode ? 'cursor-default' : 'cursor-pointer'} ${completed && !addToListMode ? 'opacity-50' : ''}`,
    backgroundColor: addToListMode && selectedForList ? 'rgb(var(--color-accent) / 0.12)' : 'rgb(var(--color-background) / 0)',
  };
}

/** Calques révélés DERRIÈRE la carte au glissement : vert (valider) à droite, gris (options) à gauche. */
function SwipeRevealLayers({ x, isValidating, completed }: { x: MotionValue<number>; isValidating: boolean; completed: boolean }) {
  const { t } = useT('tasks');
  // Point 10 : glissement façon Mail iOS. La couleur remplit la ligne, l'icône
  // SUIT le bord de la carte, et au seuil elle grossit d'un coup avec un tic
  // haptique : on sait, sans lâcher, que relâcher déclenchera l'action.
  // ⚠️ Tout dérive de la valeur `x` : ni état React ni contrôleur
  // d'animation par carte. Une liste de 300 tâches monte 300 cartes, et un
  // `useState` + deux `animate` par carte doublaient le temps de montage
  // (tests LONGUE LISTE à 20 s).
  const armed = useRef<'right' | 'left' | null>(null);
  useMotionValueEvent(x, 'change', (v) => {
    const next = v > SWIPE_THRESHOLD ? 'right' : v < -SWIPE_THRESHOLD ? 'left' : null;
    if (next !== armed.current) {
      if (next) haptic(8);
      armed.current = next;
    }
  });
  const greenIconScale = useTransform(x, (v) => (v > SWIPE_THRESHOLD ? 1.12 : 1));
  const grayIconScale = useTransform(x, (v) => (v < -SWIPE_THRESHOLD ? 1.12 : 1));
  const greenOpacity = useTransform(x, [0, 8, 80], [0, 1, 1]);
  const grayOpacity = useTransform(x, [-80, -8, 0], [1, 1, 0]);
  const greenIconOpacity = useTransform(x, [0, 24, 80], [0, 0.6, 1]);
  const grayIconOpacity = useTransform(x, [-80, -24, 0], [1, 0.6, 0]);
  // L'icône reste collée au bord qui se découvre, à 20 px de lui.
  const greenIconX = useTransform(x, (v) => Math.max(0, v - 20 - 110));
  const grayIconX = useTransform(x, (v) => Math.min(0, v + 20 + 110));
  return (
    <>
      {/* Right swipe → green bg behind */}
      <motion.div
        style={{ opacity: greenOpacity }}
        animate={isValidating ? { scale: [1, 1.04, 1] } : {}}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="absolute inset-0 bg-green-500 pointer-events-none flex items-center justify-start pl-5"
      >
        <motion.div
          style={{ opacity: greenIconOpacity, x: greenIconX, scale: greenIconScale }}
          className="flex items-center gap-2 text-white whitespace-nowrap origin-left"
        >
          <CheckCircle2 size={22} />
          <span className="text-label font-bold">{completed ? t('card.cancel') : t('card.validate')}</span>
        </motion.div>
      </motion.div>
      {/* Left swipe → gray bg behind */}
      <motion.div
        style={{ opacity: grayOpacity }}
        className="absolute inset-0 bg-slate-500 dark:bg-slate-600 pointer-events-none flex items-center justify-end pr-5"
      >
        <motion.div
          style={{ opacity: grayIconOpacity, x: grayIconX, scale: grayIconScale }}
          className="flex items-center gap-2 text-white whitespace-nowrap origin-right"
        >
          <MoreHorizontal size={22} />
          <span className="text-label font-bold">{t('card.options')}</span>
        </motion.div>
      </motion.div>
    </>
  );
}

/** Case de gauche : cocher pour la liste (ou la sélection), sinon valider la tâche. */
function TaskCardCheckbox({ task, addToListMode, selectionKind, selected, onToggleForList, onToggleComplete }: {
  task: Task;
  addToListMode: boolean;
  selectionKind: 'list' | 'select';
  selected: boolean;
  onToggleForList: () => void;
  onToggleComplete: () => void;
}) {
  const { t } = useT('tasks');
  if (addToListMode) {
    const label = selectionKind === 'select'
      ? t(selected ? 'table.deselectTaskAria' : 'table.selectTaskAria', { name: task.name })
      : t(selected ? 'card.removeFromList' : 'card.addToListShort');
    return (
      <button
        onClick={(e) => { e.stopPropagation(); onToggleForList(); }}
        className="-ml-2.5 mr-1 flex w-11 shrink-0 items-center justify-center"
        aria-label={label}
        aria-pressed={selected}
      >
        <span
          className={`w-6 h-6 rounded-md border-2 flex items-center justify-center transition-all ${
            selected
              ? 'bg-[rgb(var(--color-accent-solid))] border-[rgb(var(--color-accent-solid))]'
              : 'border-slate-400 dark:border-slate-500'
          }`}
        >
          {selected && <CheckMark />}
        </span>
      </button>
    );
  }
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onToggleComplete();
      }}
      onPointerDown={(e) => { e.stopPropagation(); }}
      className="-ml-2.5 mr-1 flex w-11 shrink-0 items-center justify-center"
      aria-label={task.completed ? t('card.markUndone') : t('card.markDone')}
      aria-pressed={task.completed}
    >
      <CheckDot checked={task.completed} />
    </button>
  );
}

const CheckMark = () => (
  <svg className="w-4 h-4 text-[rgb(var(--color-accent-solid-foreground))]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
  </svg>
);

/**
 * Méta : retard ou échéance · catégorie · durée.
 * `flex-wrap` : à 200 % de police (WCAG 1.4.4), la rangée sortait de l'écran
 * de 218 px, durée comprise, sans défilement pour l'atteindre. La catégorie
 * est absente en mode « ajout à une liste ».
 */
function TaskCardMeta({ task, category, isOverdue, section }: {
  task: Task;
  category?: { name: string } | null;
  isOverdue: boolean;
  section?: SectionKey;
}) {
  const { t } = useT('tasks');
  const subtasks = task.subtasks ?? [];
  // Sous un titre de jour, seuls le retard et « Plus tard » ont une date à dire.
  const when = isOverdue ? formatLate(task.deadline, !!section)
    : section && section !== 'later' ? null
      : task.deadline ? formatDeadlineSmart(task.deadline) : t('card.noDeadline');
  const parts: React.ReactNode[] = [];
  if (when) {
    parts.push(
      <span className={isOverdue ? 'text-[rgb(var(--color-danger-text))]' : undefined}>
        {when}
        {isOverdue && <span className="sr-only"> {t('card.overdue')}</span>}
      </span>,
    );
  }
  if (category) parts.push(<span className="min-w-0 truncate">{category.name}</span>);
  if (task.estimatedTime > 0) parts.push(<span>{formatDuration(task.estimatedTime)}</span>);
  if (subtasks.length > 0) {
    parts.push(
      <span title={t('card.subtasksDone')} className="inline-flex items-center gap-1">
        <ListChecks size={14} aria-hidden="true" />
        {subtasks.filter(s => s.completed).length}/{subtasks.length}
      </span>,
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-label text-[rgb(var(--color-text-secondary))]">
      {parts.map((part, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span aria-hidden="true">·</span>}
          {part}
        </React.Fragment>
      ))}
      <TaskStateBadges task={task} withBlockers={false} />
    </div>
  );
}

/**
 * À droite du titre : favori, puis le partage dit par un seul signe, l'avatar
 * de qui l'a envoyée, ou les collaborateurs et une invitation en attente.
 */
function TaskCardTrailing({ task, collaboratorIds, pendingInvite, friends }: {
  task: Task;
  collaboratorIds: string[] | undefined;
  pendingInvite: boolean;
  friends: Friend[];
}) {
  const { t } = useT('tasks');
  // Deux initiales pour le rond de la maquette 15. `sharedBy` est un nom
  // affichable, pas un UUID — il vient déjà résolu du repository.
  const sharedByInitials = task.sharedBy
    ? task.sharedBy.trim().split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()
    : '';
  return (
    <>

      {task.bookmarked && (
        // Maquette 149 : contour gris, plus un marque-page ambre plein (une
        // cinquième couleur sur la ligne). Le nom accessible dit l'état.
        <Bookmark size={16} className="self-center shrink-0 text-[rgb(var(--color-text-muted))]" aria-label={t('card.bookmarked')} />
      )}

      {task.sharedBy && (
        <span
          // Maquette 148 : avatar neutre, la couleur reste aux catégories.
          className="self-center shrink-0 inline-flex size-[26px] items-center justify-center rounded-full bg-[rgb(var(--color-border))] text-xs font-bold leading-none text-[rgb(var(--color-text-secondary))]"
          title={t('card.receivedFrom', { name: task.sharedBy })}
          aria-hidden="true"
        >
          {sharedByInitials}
        </span>
      )}
      {task.sharedBy && (
        <span className="sr-only">{t('card.receivedFrom', { name: task.sharedBy })}</span>
      )}
      {!task.sharedBy && task.isCollaborative && (collaboratorIds?.length ?? 0) > 0 && (
        <span className="self-center shrink-0 inline-flex items-center gap-1.5">
          <CollaboratorAvatars
            collaboratorIds={collaboratorIds}
            friends={friends}
            size="lg"
            maxVisible={3}
            openProfile
          />
          {pendingInvite && (
            <span title={t('card.pendingInvite')} className="inline-flex shrink-0">
              <Hourglass
                size={13}
                className="text-amber-500"
                aria-label={t('card.pendingInvite')}
              />
            </span>
          )}
        </span>
      )}
    </>
  );
}

export const TaskCard = React.memo(TaskCardInner, (prevProps, nextProps) => {
  return (
    prevProps.task.id === nextProps.task.id &&
    prevProps.task.name === nextProps.task.name &&
    prevProps.task.completed === nextProps.task.completed &&
    prevProps.task.bookmarked === nextProps.task.bookmarked &&
    prevProps.task.deadline === nextProps.task.deadline &&
    prevProps.task.estimatedTime === nextProps.task.estimatedTime &&
    prevProps.task.category === nextProps.task.category &&
    prevProps.addToListMode === nextProps.addToListMode &&
    prevProps.separated === nextProps.separated &&
    prevProps.section === nextProps.section &&
    prevProps.last === nextProps.last &&
    prevProps.selectedForListIds === nextProps.selectedForListIds &&
    prevProps.pendingCollaboratorTaskIds.has(prevProps.task.id) === nextProps.pendingCollaboratorTaskIds.has(nextProps.task.id)
  );
});

export type { TaskCardProps };
