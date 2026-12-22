// Libellés d'une absence. Une date sans année hors de l'année en cours tromperait.
import { useCallback } from 'react';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { todayKeyInTz } from '@/lib/timezone';
import { nextAbsence, useOrgAbsences, type OrgAbsence, type Period } from '@/modules/org-absences';

const NONE: OrgAbsence[] = [];

export function dayLabel(day: string, options: Intl.DateTimeFormatOptions = {}): string {
  const sameYear = day.slice(0, 4) === todayKeyInTz().slice(0, 4);
  return formatDate(new Date(`${day}T12:00:00`), {
    day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }), ...options,
  });
}

/** « du 4 au 8 janvier », « le 4 janvier ». */
export function usePeriodLabel(): (period: Period) => string {
  const { t } = useT('orgAdmin');
  return useCallback((p) => (p.startDay === p.endDay
    ? t('lot9Absences.periodDay', { day: dayLabel(p.startDay) })
    : t('lot9Absences.period', { start: dayLabel(p.startDay), end: dayLabel(p.endDay) })), [t]);
}

/** « Absent du ... au ... » d'une personne, ou null : absence en cours, sinon la prochaine. */
export function useAwayLabel(orgId: string | undefined): (userId: string) => string | null {
  const { t } = useT('orgAdmin');
  const { data = NONE } = useOrgAbsences(orgId);
  return useCallback((userId) => {
    const a = nextAbsence(data, userId, todayKeyInTz());
    if (!a) return null;
    return a.startDay === a.endDay
      ? t('lot9Absences.awayDay', { day: dayLabel(a.startDay) })
      : t('lot9Absences.away', { start: dayLabel(a.startDay), end: dayLabel(a.endDay) });
  }, [data, t]);
}
