import React from 'react';
import { cn } from '@/lib/utils';
import { TAP_AREA_44_Y } from './tap-area';

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean };

/** Pastille de filtre mobile : aplat au repos, couleur du texte inversée quand elle est active. */
const FilterChip = React.forwardRef<HTMLButtonElement, Props>(({ active = false, className, ...props }, ref) => (
  <button
    ref={ref}
    type="button"
    className={cn(
      TAP_AREA_44_Y,
      'inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-label font-medium transition-colors',
      active
        ? 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]'
        : 'bg-[rgb(var(--color-chip-page))] text-[rgb(var(--color-text-primary))]',
      className,
    )}
    {...props}
  />
));
FilterChip.displayName = 'FilterChip';

export default FilterChip;
