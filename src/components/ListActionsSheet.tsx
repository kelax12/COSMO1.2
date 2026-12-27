import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Pin, PinOff, Trash2, Share2 } from 'lucide-react';
import type { TaskList } from '@/modules/lists';
import { useSheetMotion } from '@/components/mobile/mobile-motion';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import { useModalA11y } from '@/hooks/use-modal-a11y';

export interface ListColorOption {
  value: string;
  color: string;
  nameKey: KeyOf<'tasks'>;
}

interface ListActionsSheetProps {
  list: TaskList | null;
  colorOptions: ListColorOption[];
  resolveListColor: (color: string) => string;
  onClose: () => void;
  onRename: (list: TaskList) => void;
  onToggleDefault: (list: TaskList) => void;
  onDelete: (list: TaskList) => void;
  onPickColor: (list: TaskList, colorValue: string) => void;
  /** Partage la liste (listes manuelles uniquement). Absent : liste d'entreprise, déjà partagée. */
  onShare?: (list: TaskList) => void;
}

const ListActionsSheet: React.FC<ListActionsSheetProps> = ({
  list,
  colorOptions,
  resolveListColor,
  onClose,
  onRename,
  onToggleDefault,
  onDelete,
  onPickColor,
  onShare,
}) => {
  const { t } = useT('common');
  const { t: tTasks } = useT('tasks');
  const sheetMotion = useSheetMotion();
  const isOpen = !!list;
  const isSmart = list?.type === 'smart';
  const currentColor = list ? resolveListColor(list.color) : '#3B82F6';

  useEffect(() => {
    if (!isOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [isOpen, onClose]);

  // C-53 — piege de focus, restitution du focus au declencheur, Echap et
  // semantique ARIA. Le nom accessible est celui que la surface portait deja.
  //
  // `list` peut etre null : la surface n'est montee que quand une liste est
  // choisie, mais le hook est appele a CHAQUE rendu, comme tout hook.
  const { ref: modalA11yRef, dialogProps: modalA11yProps } = useModalA11y<HTMLDivElement>({
    open: isOpen,
    onClose,
    label: list ? `Actions pour la liste ${list.name}` : undefined,
  });

  const content = (
    <AnimatePresence>
      {list && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
          onClick={onClose}
        >
          <motion.div
            // ⚠️ `useSheetMotion` et pas un `initial={{ y }}` en dur : sous
            // `prefers-reduced-motion`, Framer ne joue pas les transforms et
            // la valeur `initial` reste appliquee — la feuille s ouvrait
            // 100 % sous l ecran. Mesure (cf. mobile-motion.ts).
            {...sheetMotion}
            onClick={(e) => e.stopPropagation()}
            className="w-full flex flex-col"
            style={{
              backgroundColor: 'rgb(var(--color-surface))',
              paddingBottom: 'env(safe-area-inset-bottom)',
              borderRadius: '20px 20px 0 0',
            }}
            ref={modalA11yRef}
            {...modalA11yProps}
          >
            {/* Drag handle */}
            <div className="flex justify-center pt-3 pb-2 shrink-0">
              <div className="w-9 h-[4px] rounded-full" style={{ backgroundColor: 'rgb(var(--color-border))' }} />
            </div>

            {/* Header — nom + pastille couleur, compact */}
            <div className="flex items-center gap-2.5 px-5 pb-3">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: currentColor }}
              />
              <span
                className="text-[13px] font-semibold uppercase tracking-wider truncate"
                style={{ color: 'rgb(var(--color-text-secondary))' }}
              >
                {list.name}
              </span>
            </div>

            {/* Séparateur */}
            <div className="h-px mx-0" style={{ backgroundColor: 'rgb(var(--color-border))' }} />

            {/* Palette couleur — petits cercles compacts, masquée pour smart */}
            {!isSmart && (
              <>
                <div className="px-5 py-3.5">
                  <div className="flex items-center gap-3 flex-wrap">
                    {colorOptions.map((opt) => {
                      const selected = list.color === opt.value ||
                        (list.color.startsWith('#') && list.color.toLowerCase() === opt.color.toLowerCase());
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => onPickColor(list, opt.value)}
                          aria-label={tTasks(opt.nameKey)}
                          aria-pressed={selected}
                          className="min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 rounded-full"
                          style={{ ['--tw-ring-color' as string]: opt.color }}
                        >
                          <span
                            className="w-[26px] h-[26px] rounded-full transition-transform"
                            style={{
                              backgroundColor: opt.color,
                              boxShadow: selected
                                ? `0 0 0 2.5px rgb(var(--color-surface)), 0 0 0 4.5px ${opt.color}`
                                : 'none',
                              transform: selected ? 'scale(1.15)' : 'scale(1)',
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="h-px" style={{ backgroundColor: 'rgb(var(--color-border))' }} />
              </>
            )}

            {/* Actions — style iOS natif : icône nue + texte, séparateurs fins */}
            <div>
              {/* Renommer */}
              {!isSmart && (
                <>
                  <button
                    type="button"
                    onClick={() => { onRename(list); onClose(); }}
                    className="w-full flex items-center gap-4 px-5 min-h-[54px] text-left active:opacity-50 transition-opacity"
                  >
                    <Pencil
                      size={17}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      style={{ color: 'rgb(var(--color-text-secondary))', flexShrink: 0 }}
                    />
                    <span className="text-[16px]" style={{ color: 'rgb(var(--color-text-primary))' }}>
                      {tTasks('lists.menuRename')}
                    </span>
                  </button>
                  <div className="h-px ml-[60px]" style={{ backgroundColor: 'rgb(var(--color-border))' }} />
                </>
              )}

              {/* Partager — listes manuelles uniquement */}
              {!isSmart && onShare && (
                <>
                  <button
                    type="button"
                    onClick={() => { onShare(list); onClose(); }}
                    className="w-full flex items-center gap-4 px-5 min-h-[54px] text-left active:opacity-50 transition-opacity"
                  >
                    <Share2
                      size={17}
                      strokeWidth={1.75}
                      aria-hidden="true"
                      className="text-teal-600 dark:text-teal-400"
                      style={{ flexShrink: 0 }}
                    />
                    <span className="text-[16px]" style={{ color: 'rgb(var(--color-text-primary))' }}>
                      {tTasks('lists.menuShare')}
                    </span>
                  </button>
                  <div className="h-px ml-[60px]" style={{ backgroundColor: 'rgb(var(--color-border))' }} />
                </>
              )}

              {/* Épingler / Désépingler */}
              <button
                type="button"
                onClick={() => { onToggleDefault(list); onClose(); }}
                className="w-full flex items-center gap-4 px-5 min-h-[54px] text-left active:opacity-50 transition-opacity"
              >
                {list.isDefault
                  ? <PinOff size={17} strokeWidth={1.75} aria-hidden="true" style={{ color: 'rgb(var(--color-text-secondary))', flexShrink: 0 }} />
                  : <Pin    size={17} strokeWidth={1.75} aria-hidden="true" style={{ color: 'rgb(var(--color-text-secondary))', flexShrink: 0 }} />
                }
                <span className="text-[16px]" style={{ color: 'rgb(var(--color-text-primary))' }}>
                  {list.isDefault ? t('listActions.removeDefault') : t('listActions.setDefault')}
                </span>
              </button>
            </div>

            {/* Supprimer — groupe séparé, rouge */}
            <div className="h-px" style={{ backgroundColor: 'rgb(var(--color-border))' }} />
            <div
              className="mx-4 my-3 rounded-xl overflow-hidden"
              style={{ backgroundColor: 'rgba(239,68,68,0.06)' }}
            >
              <button
                type="button"
                onClick={() => { onDelete(list); onClose(); }}
                className="w-full flex items-center gap-4 px-4 min-h-[50px] text-left active:opacity-50 transition-opacity"
              >
                <Trash2 size={17} strokeWidth={1.75} aria-hidden="true" className="text-red-500 shrink-0" />
                <span className="text-[16px] text-red-500">
                  {t('actions.delete')}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(content, document.body);
};

export default ListActionsSheet;
