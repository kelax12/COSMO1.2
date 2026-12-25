import React from 'react';
import { SectionTitle } from '@/components/mobile';
import { useT } from '@/i18n/useT';
import { formatDeadlineSmart } from './helpers';
import RescheduleAllMenu from './RescheduleAllMenu';
import type { SectionRow } from './mobile-sections';

interface Props {
  row: SectionRow;
  onSnoozeAll?: (deadline: string) => void;
}

/** « En retard », « Aujourd'hui », « Lundi »… : le titre d'un jour de la liste mobile. */
export const MobileSectionHeader = React.forwardRef<HTMLDivElement, Props>(({ row, onSnoozeAll }, ref) => {
  const { t } = useT('tasks');
  const day = formatDeadlineSmart(row.deadline);
  const title = row.section === 'late' || row.section === 'later' || row.section === 'none'
    ? t(`sections.${row.section}`)
    : day.charAt(0).toLocaleUpperCase() + day.slice(1);
  return (
    // `padding` et non `margin` : le virtualiseur mesure la boîte.
    <div ref={ref} className="pt-4">
      <SectionTitle
        className="mt-0"
        title={title}
        action={row.section === 'late' && onSnoozeAll
          ? <RescheduleAllMenu onSnoozeAll={onSnoozeAll} className="min-h-touch shrink-0 pl-3 text-label font-medium text-[rgb(var(--color-accent))]" />
          : undefined}
      />
    </div>
  );
});
MobileSectionHeader.displayName = 'MobileSectionHeader';
