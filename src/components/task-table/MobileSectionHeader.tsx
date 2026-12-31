import React from 'react';
import { useT } from '@/i18n/useT';
import { formatDate } from '@/i18n/format';
import { formatDeadlineSmart } from './helpers';
import RescheduleAllMenu from './RescheduleAllMenu';
import { dayBlock, type SectionRow } from './mobile-sections';

interface Props {
  row: SectionRow;
  onSnoozeAll?: (deadline: string) => void;
}

/**
 * « En retard », « Aujourd'hui », « Lundi »… : le haut du bloc teinté d'un jour,
 * avec sa date en face. Même corps que les blocs de l'accueil.
 */
export const MobileSectionHeader = React.forwardRef<HTMLDivElement, Props>(({ row, onSnoozeAll }, ref) => {
  const { t } = useT('tasks');
  const day = formatDeadlineSmart(row.deadline);
  const dated = row.section.startsWith('day-') && !!row.deadline;
  const title = dated ? day.charAt(0).toLocaleUpperCase() + day.slice(1) : t(`sections.${row.section as 'late' | 'later' | 'none'}`);
  return (
    // `padding` et non `margin` : le virtualiseur mesure la boîte.
    <div ref={ref} className="pt-2.5">
      <div {...dayBlock(row.section)} data-first="" className="m-day flex min-h-[60px] items-center justify-between gap-3 px-gutter pt-1.5">
        <h2 className="min-w-0 font-hero text-display font-bold leading-tight tracking-[-0.035em] text-[var(--day-ink)]">{title}</h2>
        {dated && (
          <span className="shrink-0 text-body font-semibold text-[var(--day-ink)]">
            {formatDate(new Date(row.deadline!), { day: 'numeric', month: 'short' })}
          </span>
        )}
        {row.section === 'late' && onSnoozeAll && (
          <RescheduleAllMenu onSnoozeAll={onSnoozeAll} className="min-h-touch shrink-0 text-body font-semibold text-[var(--day-ink)]" />
        )}
      </div>
    </div>
  );
});
MobileSectionHeader.displayName = 'MobileSectionHeader';
