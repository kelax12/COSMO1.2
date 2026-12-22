// « Absent du ... au ... » dans les choix de personne. Catalogue `org` : ces
// choix servent aussi à des pages perso, qui ne chargent pas `orgAdmin`.
import { useCallback } from 'react';
import { useT } from '@/i18n/useT';
import { todayKeyInTz } from '@/lib/timezone';
import { nextAbsence } from '@/modules/org-absences/cover';
import { useOrgAbsences } from '@/modules/org-absences/queries';
import type { OrgAbsence } from '@/modules/org-absences/types';
import { dayLabel } from './day-label';

const NONE: OrgAbsence[] = [];

/** « Absent du ... au ... » d'une personne, ou null : absence en cours, sinon la prochaine. */
export function useAwayLabel(orgId: string | undefined): (userId: string) => string | null {
  const { t } = useT('org');
  const { data = NONE } = useOrgAbsences(orgId);
  return useCallback((userId) => {
    const a = nextAbsence(data, userId, todayKeyInTz());
    if (!a) return null;
    return a.startDay === a.endDay
      ? t('lot9Absences.awayDay', { day: dayLabel(a.startDay) })
      : t('lot9Absences.away', { start: dayLabel(a.startDay), end: dayLabel(a.endDay) });
  }, [data, t]);
}
