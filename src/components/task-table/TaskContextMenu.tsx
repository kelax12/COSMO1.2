import React from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Pencil, Bookmark, UserPlus, Calendar, ListPlus, Trash2, CheckCircle2, RotateCcw, type LucideIcon } from 'lucide-react';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import { useT } from '@/i18n/useT';
import { haptic } from '@/components/mobile/mobile-motion';
import { archiveAction } from './archive-action';
import { formatDeadlineSmart } from './helpers';

export interface TaskContextMenuTask {
  id: string;
  name: string;
  completed: boolean;
  bookmarked: boolean;
  deadline?: string;
  archivedAt?: string | null;
}

interface TaskContextMenuProps {
  open: boolean;
  /** Rectangle de la ligne appuyée, en coordonnées de la fenêtre. */
  anchor: DOMRect | null;
  task: TaskContextMenuTask;
  categoryName?: string;
  categoryColor: string;
  onClose: () => void;
  onEdit: (id: string) => void;
  onToggleComplete: (id: string) => void;
  onToggleBookmark: (id: string) => void;
  onOpenCollaborator: (id: string) => void;
  onScheduleTask: (id: string) => void;
  onAddToList: (id: string) => void;
  onDeleteTask: (id: string) => void;
  /** Archiver ou désarchiver ; absent sur une tâche reçue. */
  onArchive?: () => void;
}

const MENU_WIDTH = 272;
const ROW_HEIGHT = 44;
const GAP = 8;
const EDGE = 12;

interface MenuItem {
  key: string;
  label: string;
  icon: LucideIcon;
  run: () => void;
  destructive?: boolean;
  /** Filet épais AVANT la rangée : sépare les groupes, comme iOS. */
  groupStart?: boolean;
}

const archiveItems = (task: TaskContextMenuTask, press: (() => void) | undefined, t: ReturnType<typeof useT<'tasks'>>['t']): MenuItem[] => {
  const { icon, labelKey } = archiveAction(task);
  return press ? [{ key: 'archive', label: t(labelKey), icon, run: press }] : [];
};

/**
 * Menu contextuel d'une tâche, ouvert par appui long (point 13 du design
 * mobile).
 *
 * Inspiration : les menus contextuels d'iOS : l'écran se floute, la ligne
 * appuyée se soulève à sa place, et une liste d'actions compacte apparaît
 * collée à elle (dessous, ou dessus s'il n'y a pas la place). Libellé à
 * gauche, icône à droite, l'action destructive en rouge dans son groupe.
 *
 * Le glissement vers la gauche ouvre toujours la feuille `TaskActionsSheet`
 * (maquette 86) ; clavier et clic droit aussi (C-111, C-118) : ce menu ne
 * remplace que l'appui long, geste de doigt pur.
 */
const TaskContextMenu: React.FC<TaskContextMenuProps> = ({
  open,
  anchor,
  task,
  categoryName,
  categoryColor,
  onClose,
  onEdit,
  onToggleComplete,
  onToggleBookmark,
  onOpenCollaborator,
  onScheduleTask,
  onAddToList,
  onDeleteTask,
  onArchive,
}) => {
  const { t } = useT('tasks');
  const reduce = useReducedMotion();
  const isOpen = open && !!anchor;
  const { ref, dialogProps } = useModalA11y<HTMLDivElement>({
    open: isOpen,
    onClose,
    label: t('card.actionsFor', { name: task.name }),
  });

  if (typeof document === 'undefined') return null;

  const run = (fn: (id: string) => void) => () => {
    haptic(8);
    onClose();
    fn(task.id);
  };

  const items: MenuItem[] = [
    {
      key: 'complete',
      label: task.completed ? t('card.markUndone') : t('card.markDone'),
      icon: task.completed ? RotateCcw : CheckCircle2,
      run: run(onToggleComplete),
    },
    { key: 'edit', label: t('card.edit'), icon: Pencil, run: run(onEdit) },
    {
      key: 'bookmark',
      label: task.bookmarked ? t('card.unfavorite') : t('card.favorite'),
      icon: Bookmark,
      run: run(onToggleBookmark),
    },
    ...(!task.completed
      ? [{ key: 'schedule', label: t('card.schedule'), icon: Calendar, run: run(onScheduleTask), groupStart: true }]
      : []),
    { key: 'list', label: t('card.addToList'), icon: ListPlus, run: run(onAddToList), groupStart: task.completed },
    { key: 'collab', label: t('card.addCollaborator'), icon: UserPlus, run: run(onOpenCollaborator) },
    ...archiveItems(task, onArchive && run(onArchive), t),
    { key: 'delete', label: t('card.delete'), icon: Trash2, run: run(onDeleteTask), destructive: true, groupStart: true },
  ];

  // ── Placement : la ligne reste à sa place, le menu se colle dessous, ou
  // dessus s'il déborderait de l'écran (tab bar comprise). ──
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
  const groupGaps = items.filter((i) => i.groupStart).length * 8;
  const menuHeight = items.length * ROW_HEIGHT + groupGaps;
  const bottomLimit = vh - 64 - EDGE; // la tab bar
  const rect = anchor ?? new DOMRect(0, 0, vw, 60);
  const previewTop = Math.max(EDGE, Math.min(rect.top, bottomLimit - rect.height));
  const below = previewTop + rect.height + GAP + menuHeight <= bottomLimit;
  const menuTop = below
    ? previewTop + rect.height + GAP
    : Math.max(EDGE, previewTop - GAP - menuHeight);
  const menuLeft = Math.min(Math.max(EDGE, rect.left + EDGE), vw - MENU_WIDTH - EDGE);

  const spring = reduce ? { duration: 0 } : { type: 'spring' as const, damping: 26, stiffness: 380 };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="ctx-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          className="fixed inset-0 z-[9999] bg-black/35 backdrop-blur-md md:hidden"
          onClick={onClose}
          role="presentation"
        >
          {/* La ligne soulevée, à sa place exacte. */}
          <motion.div
            aria-hidden="true"
            initial={reduce ? false : { scale: 1 }}
            animate={{ scale: 1.03 }}
            exit={{ scale: 1, opacity: 0 }}
            transition={spring}
            className="fixed flex items-center gap-3 rounded-2xl px-4 shadow-[0_12px_40px_-8px_rgba(0,0,0,0.55)]"
            style={{
              top: previewTop,
              left: rect.left + 6,
              width: rect.width - 12,
              minHeight: rect.height,
              backgroundColor: 'rgb(var(--color-elevated))',
            }}
          >
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: categoryColor }} />
            <span className="min-w-0 flex-1 py-3">
              <span className="block text-body font-semibold leading-snug line-clamp-2 text-[rgb(var(--color-text-primary))]">
                {task.name}
              </span>
              <span className="block truncate text-caption text-[rgb(var(--color-text-muted))]">
                {categoryName || t('card.noCategoryShort')}
                {task.deadline ? ` · ${formatDeadlineSmart(task.deadline)}` : ''}
              </span>
            </span>
          </motion.div>

          {/* Le menu. */}
          <motion.div
            ref={ref}
            {...dialogProps}
            role="menu"
            onClick={(e) => e.stopPropagation()}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
            transition={spring}
            className="fixed overflow-hidden rounded-2xl"
            style={{
              top: menuTop,
              left: menuLeft,
              width: MENU_WIDTH,
              transformOrigin: below ? 'top left' : 'bottom left',
              backgroundColor: 'rgb(var(--color-elevated) / 0.94)',
              backdropFilter: 'blur(24px) saturate(1.5)',
              WebkitBackdropFilter: 'blur(24px) saturate(1.5)',
            }}
          >
            {items.map((item, idx) => (
              <React.Fragment key={item.key}>
                {item.groupStart && idx > 0 && (
                  <div className="h-2 bg-[rgb(var(--color-background)/0.7)]" aria-hidden="true" />
                )}
                {!item.groupStart && idx > 0 && (
                  <div className="h-px bg-[rgb(var(--color-border-muted))]" aria-hidden="true" />
                )}
                <button
                  type="button"
                  role="menuitem"
                  data-press="none"
                  onClick={item.run}
                  className="flex w-full items-center gap-3 px-4 text-left active:bg-[rgb(var(--color-hover))] transition-colors"
                  style={{ minHeight: ROW_HEIGHT }}
                >
                  <span
                    className={`flex-1 min-w-0 truncate text-body ${item.destructive ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-primary))]'}`}
                  >
                    {item.label}
                  </span>
                  <item.icon
                    size={18}
                    strokeWidth={1.9}
                    aria-hidden="true"
                    fill={item.key === 'bookmark' && task.bookmarked ? 'currentColor' : 'none'}
                    className={item.destructive ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-secondary))]'}
                  />
                </button>
              </React.Fragment>
            ))}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default TaskContextMenu;
