import { useCallback } from 'react';
import { useT } from '@/i18n/useT';
import type { Period } from '@/modules/org-absences';
import { dayLabel } from './day-label';

/** « du 4 au 8 janvier », « le 4 janvier ». */
export function usePeriodLabel(): (period: Period) => string {
  const { t } = useT('orgAdmin');
  return useCallback((p) => (p.startDay === p.endDay
    ? t('lot9Absences.periodDay', { day: dayLabel(p.startDay) })
    : t('lot9Absences.period', { start: dayLabel(p.startDay), end: dayLabel(p.endDay) })), [t]);
}
