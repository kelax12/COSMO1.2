import { useMemo } from 'react';
import type { EventInput } from '@fullcalendar/react';
import { useMemberBusy } from '@/modules/events';
import type { OrgMember } from '@/modules/organizations';
import type { EventsWindow } from '@/pages/agenda/calendar-events';
import { ABSENCE_SKIN, useAbsenceBackground } from './absences/absence-calendar';
import { useT } from '@/i18n/useT';

const BUSY = 'busy:';

/**
 * Fond de l'agenda d'un membre : ses absences, et son agenda personnel en gris,
 * « Occupé », rien de plus (mig. 298).
 */
export function useMemberBackground(member: OrgMember, window: EventsWindow): EventInput[] {
  const { t } = useT('orgAdmin');
  const { data } = useMemberBusy(member.userId, window.start, window.end);
  const absences = useAbsenceBackground(member);
  return useMemo(() => [...absences, ...(data ?? []).map((slot) => ({
    id: `${BUSY}${slot.start}`, title: t('agendaSheet.busy'), display: 'background', overlap: false,
    start: slot.start, end: slot.end,
  }))], [absences, data, t]);
}

/** Refus au geste ; la base refuse aussi (`member_busy`). Une absence n'empêche rien. */
export const isFreeSlot = (other: { id: string }): boolean => !other.id.startsWith(BUSY);

/** Réglages du calendrier d'un membre : habillage du fond, gestes refusés sur « Occupé ». */
export const MEMBER_CALENDAR = { ...ABSENCE_SKIN, selectOverlap: isFreeSlot, eventOverlap: isFreeSlot };
