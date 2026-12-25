import React from 'react';
import { cn } from '@/lib/utils';

/** Barre d'avancement de 6 px. Décorative : le pourcentage s'écrit à côté. */
const ProgressTrack: React.FC<{ value: number; color?: string; className?: string }> = ({ value, color, className }) => (
  <span aria-hidden="true" className={cn('block h-1.5 w-full overflow-hidden rounded-full bg-[rgb(var(--color-chip-bg))]', className)}>
    <span
      className="block h-full rounded-full transition-[width] duration-500"
      style={{ width: `${Math.max(0, Math.min(100, value))}%`, backgroundColor: color ?? 'rgb(var(--color-accent))' }}
    />
  </span>
);

export default ProgressTrack;
