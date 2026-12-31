import React from 'react';
import { motion, type MotionValue } from 'framer-motion';
import { cn } from '@/lib/utils';

interface Props {
  cancelLabel: string;
  onCancel: () => void;
  title?: React.ReactNode;
  submitLabel: string;
  onSubmit: () => void;
  /** Le formulaire peut partir. Sinon l'action reste touchable et dit ce qui manque. */
  ready: boolean;
  disabled?: boolean;
  /** Largeur de la poignée, pour une feuille qui se glisse (`useBottomSheet`). Absente : pas de poignée. */
  handleBarWidth?: MotionValue<number>;
  className?: string;
}

const SIDE = 'flex min-h-touch min-w-16 shrink-0 items-center text-body';

/** Tête d'une fiche de création ou d'édition sur téléphone : « Annuler · Titre · Créer », sur la couleur du module. */
const ToneSheetHead: React.FC<Props> = ({
  cancelLabel, onCancel, title, submitLabel, onSubmit, ready, disabled, handleBarWidth, className,
}) => (
  <div className={cn('m-on-tone shrink-0 pt-2.5', className)}>
    {handleBarWidth && (
      <div className="flex justify-center pb-2">
        <motion.div style={{ width: handleBarWidth }} className="h-1 rounded-full bg-[rgb(var(--color-text-primary)/0.45)]" />
      </div>
    )}
    <div className="flex items-center justify-between gap-2 px-gutter">
      <button type="button" onClick={onCancel} className={SIDE}>{cancelLabel}</button>
      <span className="min-w-0 truncate text-body font-medium">{title}</span>
      <button
        type="button"
        onClick={onSubmit}
        disabled={disabled}
        aria-disabled={!ready}
        className={`${SIDE} justify-end font-semibold transition-opacity ${ready ? '' : 'opacity-60'}`}
      >
        {submitLabel}
      </button>
    </div>
  </div>
);

export default ToneSheetHead;
