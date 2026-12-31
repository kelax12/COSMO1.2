// Création rapide sur téléphone : une feuille basse SANS voile, le créneau choisi
// reste lisible au-dessus. Le piège de focus et Échap vivent dans `QuickEventCard`.
import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import AddCategoryButton from '@/components/AddCategoryButton';
import CategoryTreeSelect from '@/components/category/CategoryTreeSelect';
import { useSheetDrag, useSheetMotion } from '@/components/mobile/mobile-motion';
import { useKeyboardInset } from '@/lib/hooks/use-keyboard-inset';
import type { Category } from '@/modules/categories';
import { useT } from '@/i18n/useT';

interface QuickEventSheetProps {
  /** Jour et heures du créneau, déjà dans le fuseau d'affichage. */
  day: string;
  time: string;
  title: string;
  onTitle: (title: string) => void;
  category: string;
  onCategory: (id: string) => void;
  categories: Category[];
  onAddCategory?: () => void;
  onSubmit: () => void;
  /** Ouvre le formulaire complet avec ce qui est déjà saisi. */
  onMore: () => void;
  onClose: () => void;
}

/** Remonte le créneau en haut de la grille : la feuille et le clavier couvrent le reste. */
function revealSlot() {
  const mirror = document.querySelector('.mobile-calendar .cosmo-fc-mirror');
  const scroller = mirror?.closest('[data-cosmo-scroller]');
  if (mirror && scroller) scroller.scrollTop += mirror.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 16;
}

const ROW = 'flex min-h-[52px] items-center justify-between border-t border-[rgb(var(--color-border-muted))] text-body';

const QuickEventSheet: React.FC<QuickEventSheetProps> = ({
  day, time, title, onTitle, category, onCategory, categories, onAddCategory, onSubmit, onMore, onClose,
}) => {
  const { t } = useT('agenda');
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  const sheetMotion = useSheetMotion();
  const sheetDrag = useSheetDrag(close);
  // 🔴 Le doigt qui a ouvert la feuille se lève au-dessus d'elle : son clic ne la ferme
  // pas, seul un toucher COMMENCÉ dehors le fait.
  const pressedOutside = useRef(false);
  const keyboard = useKeyboardInset(true);
  // Une image plus tard : la place sous la grille arrive avec l'effet de `QuickEventCard`.
  useEffect(() => {
    const frame = requestAnimationFrame(revealSlot);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <AnimatePresence onExitComplete={onClose}>
      {open && (
        <div
          key="sheet"
          className="absolute inset-0 flex items-end"
          style={{ paddingBottom: keyboard }}
          onPointerDown={(e) => { pressedOutside.current = e.target === e.currentTarget; }}
          onClick={(e) => { if (pressedOutside.current && e.target === e.currentTarget) close(); }}
        >
          <motion.form
            {...sheetMotion}
            {...sheetDrag}
            data-quick-event-sheet
            onSubmit={(e) => { e.preventDefault(); onSubmit(); }}
            className="w-full rounded-t-sheet border-t border-[rgb(var(--color-border))] bg-[rgb(var(--color-elevated))] px-5 pb-[calc(12px+env(safe-area-inset-bottom))]"
          >
            <div aria-hidden="true" className="flex justify-center pb-1 pt-2">
              <div className="h-[5px] w-9 rounded-full bg-[rgb(var(--color-border-strong))]" />
            </div>
            <input
              autoFocus
              value={title}
              onChange={(e) => onTitle(e.target.value)}
              aria-label={t('quickCreate.titlePlaceholder')}
              placeholder={t('quickCreate.titlePlaceholder')}
              enterKeyHint="done"
              className="no-input-chrome min-h-[60px] w-full bg-transparent font-hero text-title font-bold text-[rgb(var(--color-text-primary))] placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none"
            />
            <div className={ROW}>
              <span className="text-[rgb(var(--color-text-secondary))]">{day}</span>
              <span className="tabular-nums text-[rgb(var(--color-text-primary))]">{time}</span>
            </div>
            {categories.length > 0 ? (
              <div className="border-t border-[rgb(var(--color-border-muted))] py-1 [&>button]:-mx-4 [&>button]:w-[calc(100%+2rem)]">
                <CategoryTreeSelect value={category} onChange={onCategory} categories={categories} panelClassName="z-[70]" cellLabel={t('quickCreate.categoryPlaceholder')} />
              </div>
            ) : onAddCategory && (
              <div className={ROW}>
                <span className="text-[rgb(var(--color-text-secondary))]">{t('quickCreate.categoryPlaceholder')}</span>
                <AddCategoryButton onClick={onAddCategory} ariaLabel={t('quickCreate.addCategory')} />
              </div>
            )}
            <button
              type="submit"
              disabled={!title.trim()}
              className="mt-2 min-h-[52px] w-full rounded-full bg-[rgb(var(--color-accent-solid))] text-body font-semibold text-[rgb(var(--color-accent-solid-foreground))] disabled:opacity-40"
            >
              {t('quickCreate.create')}
            </button>
            <button type="button" onClick={onMore} className="min-h-touch w-full text-body font-medium text-[rgb(var(--color-accent))]">
              {t('quickCreate.more')}
            </button>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
};

export default QuickEventSheet;
