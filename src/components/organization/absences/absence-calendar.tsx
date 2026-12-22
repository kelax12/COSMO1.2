import { useMemo } from 'react';
import type { EventInput } from '@fullcalendar/react';
import type { OrgMember } from '@/modules/organizations';
import { useOrgAbsences } from '@/modules/org-absences';
import { addDaysToKey } from '@/lib/timezone';
import { useT } from '@/i18n/useT';

/** Les journées d'absence, en fond de calendrier. Le mot est écrit : jamais la couleur seule. */
export function useAbsenceBackground(member: OrgMember): EventInput[] {
  const { t } = useT('orgAdmin');
  const { data } = useOrgAbsences(member.orgId);
  return useMemo(() => (data ?? []).filter((a) => a.userId === member.userId).map((a) => ({
    id: `absence:${a.id}`, title: t('lot9Absences.calendar'), display: 'background', allDay: true,
    start: a.startDay, end: addDaysToKey(a.endDay, 1),
  })), [data, member.userId, t]);
}

/** Habillage de ces journées (`src/index.css` § FullCalendar). */
export const ABSENCE_SKIN = {
  backgroundEventClass: 'cosmo-fc-absence',
  backgroundEventContent: (info: { event: { title: string } }) => (
    <span className="cosmo-fc-absence-label">{info.event.title}</span>
  ),
};
