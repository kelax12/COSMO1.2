import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { createPortal } from 'react-dom';
import { FADE_TRANSITION, useRecedeWhileOpen, useSheetMotion } from './mobile-motion';
import { useSheetDrag } from './sheet-drag';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import type { PageTone } from '@/components/layout/page-tone';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Libellé accessible du panneau (role="dialog"). */
  ariaLabel: string;
  className?: string;
  /**
   * Feuille ouverte mais INVISIBLE et traversable : un geste parti d'elle
   * continue au-dessus de l'écran (appui long d'une tâche à glisser dans
   * l'agenda). La démonter perdrait la cible du doigt, et avec
   * elle la fin du geste.
   */
  concealed?: boolean;
  /** Feuille à la couleur d'un module (« Pleine couleur ») : aplat jusqu'à la poignée. */
  tone?: PageTone;
}

/**
 * Feuille bas-d'écran sur mobile, dialogue centré sur desktop (`sm:` et plus).
 *
 * Extrait de la modale de choix Premium (PremiumPage) et de la structure
 * reprise à l'identique par les feuilles maison, au lieu de deux copies qui
 * divergeraient avec le temps, une seule brique. Cf. docs/MOBILE.md.
 */
export default function BottomSheet({ open, onClose, children, ariaLabel, className, concealed = false, tone }: BottomSheetProps) {
  // Mouvement ET geste viennent des helpers du design system : c'est la
  // primitive, elle ne peut pas etre l'endroit ou la convention se reecrit
  // a la main. `useSheetDrag` porte les memes seuils (80 px OU 500 px/s) et
  // le meme retour haptique que la version qui vivait ici.
  const sheetMotion = useSheetMotion();
  const sheetDrag = useSheetDrag(onClose);
  // C-53 — `role`/`aria-modal` etaient deja poses ici, mais rien ne piegeait
  // le focus ni ne le rendait au declencheur, et Echap ne fermait pas : une
  // feuille annoncee comme modale sans en avoir le comportement clavier.
  const { ref: panelRef, dialogProps } = useModalA11y<HTMLDivElement>({
    open,
    onClose,
    label: ariaLabel,
  });

  // Point 12 : l'écran recule derrière la feuille (mobile, cf. index.css).
  // Pas en mode `concealed` : la feuille est alors invisible et traversable.
  useRecedeWhileOpen(open && !concealed);

  if (typeof document === 'undefined') return null;

  // Portail dans <body> : la coque mobile (`data-mobile-shell`) recule et se
  // transforme quand une feuille est ouverte ; une feuille rendue DEDANS
  // reculerait avec elle, et son `position: fixed` deviendrait relatif à la
  // coque transformée.
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="sheet-backdrop"
          initial={{ opacity: 0 }}
          // `concealed` passe par l'animation : framer pose l'opacité en style
          // en ligne, qu'une classe `opacity-0` ne recouvrirait pas.
          animate={{ opacity: concealed ? 0 : 1 }}
          exit={{ opacity: 0 }}
          transition={FADE_TRANSITION}
          className={cn('fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4', concealed && 'pointer-events-none')}
          onClick={concealed ? undefined : onClose}
          role="presentation"
        >
          <motion.div
            key="sheet-panel"
            ref={panelRef}
            {...dialogProps}
            data-tone={tone}
            {...sheetMotion}
            {...(concealed ? {} : sheetDrag)}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              // Une feuille est blanche en clair : ses pastilles reprennent l'aplat gris.
              '[--color-chip-page:var(--color-chip-bg)]',
              // Point 5 : palier « feuille » (--color-elevated) sur mobile, sans
              // ombre ; le desktop garde sa surface et son ombre de dialogue.
              'w-full sm:max-w-md bg-[rgb(var(--color-elevated))] sm:bg-[rgb(var(--color-surface))] sm:rounded-2xl rounded-t-sheet sm:shadow-2xl flex flex-col max-h-[92vh]',
              tone && 'bg-[rgb(var(--tone))] sm:bg-[rgb(var(--tone))]',
              className,
            )}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className={cn('sm:hidden flex justify-center pt-2 pb-1', tone && 'm-on-tone')} aria-hidden="true">
              <div className="w-9 h-[5px] rounded-full bg-[rgb(var(--color-border-strong))]" />
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
