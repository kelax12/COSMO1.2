import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CONTROL_TRANSITION, haptic, useScrolledDown } from './mobile-motion';

interface ExtendedFabProps {
  /** Libellé visible en haut de page, et nom accessible en permanence. */
  label: string;
  onClick: () => void;
  className?: string;
  'data-tutorial-id'?: string;
}

/**
 * Bouton de création flottant, mobile seulement.
 *
 * Inspiration : le bouton « Nouveau message » de Gmail Android (FAB étendu de
 * Material 3) : icône + libellé en haut de page, il se réduit à l'icône dès
 * qu'on défile vers le bas, et reprend son libellé quand on remonte.
 *
 * Position : au-dessus de la tab bar (64 px + safe-area + 12 px), à droite.
 * Le libellé est TOUJOURS le nom accessible : réduit, le bouton reste annoncé.
 */
const ExtendedFab: React.FC<ExtendedFabProps> = ({ label, onClick, className, ...rest }) => {
  const collapsed = useScrolledDown();
  return (
    <motion.button
      type="button"
      layout
      transition={CONTROL_TRANSITION}
      onClick={() => { haptic(10); onClick(); }}
      aria-label={label}
      data-tutorial-id={rest['data-tutorial-id']}
      data-press="soft"
      className={cn(
        'md:hidden fixed right-4 bottom-[calc(64px+env(safe-area-inset-bottom)+12px)] z-30',
        'h-14 min-w-14 rounded-2xl flex items-center justify-center gap-2 overflow-hidden',
        'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]',
        'shadow-[0_8px_24px_-6px_rgba(0,0,0,0.45)]',
        collapsed ? 'px-0 w-14' : 'pl-4 pr-5',
        className,
      )}
    >
      <motion.span layout="position" className="flex shrink-0">
        <Plus size={24} strokeWidth={2.25} aria-hidden="true" />
      </motion.span>
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.span
            key="label"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12 }}
            className="text-label font-semibold whitespace-nowrap"
            aria-hidden="true"
          >
            {label}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};

export default ExtendedFab;
