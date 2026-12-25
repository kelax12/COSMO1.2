import React from 'react';
import { cn } from '@/lib/utils';

interface Props {
  title: string;
  /** Une action au plus, à droite (« Voir tout », « Tout replanifier »). */
  action?: React.ReactNode;
  className?: string;
}

/** Titre d'une section de page mobile. Pour un libellé de groupe, `SectionHeader`. */
const SectionTitle: React.FC<Props> = ({ title, action, className }) => (
  <div className={cn('mt-5 flex min-h-touch items-center gap-3', className)}>
    <h2 className="min-w-0 flex-1 text-title font-bold tracking-[-0.025em] text-[rgb(var(--color-text-primary))]">{title}</h2>
    {action}
  </div>
);

/** L'action d'un `SectionTitle` : du texte en accent, sur une cible de 44 px. */
export const SectionLink: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement>> = ({ className, ...props }) => (
  <button type="button" className={cn('min-h-touch shrink-0 pl-3 text-label font-medium text-[rgb(var(--color-accent))]', className)} {...props} />
);

export default SectionTitle;
