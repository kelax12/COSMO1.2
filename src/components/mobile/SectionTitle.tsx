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

export default SectionTitle;
