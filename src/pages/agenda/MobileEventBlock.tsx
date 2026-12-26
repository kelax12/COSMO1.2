import React from 'react';
import type { EventDisplayInfo } from '@fullcalendar/react';
import { formatTime } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import EventMarks from './EventMarks';

/** Sans couleur : l'aperçu de la création rapide, qui suit la catégorie choisie dans sa fiche. */
const FALLBACK = 'var(--cosmo-mirror-color, rgb(var(--color-accent-solid)))';
const clock = (date: Date) => formatTime(date, { hour: '2-digit', minute: '2-digit' });

/** Corps du titre : vue mois, bloc d'une ligne, bloc de plusieurs lignes. */
function titleClass(month: boolean, roomy: boolean): string {
  if (month) return 'text-caption leading-tight';
  return roomy ? 'text-body leading-snug' : 'text-label leading-none';
}

/**
 * Un évènement sur téléphone : la couleur de sa catégorie en filet et en voile,
 * le texte dans la couleur du texte. Le bloc FullCalendar reste transparent
 * (`cosmo-event-tinted`). L'auteur d'un évènement partagé est dans sa fiche.
 */
const MobileEventBlock: React.FC<{ info: EventDisplayInfo; badge?: React.ReactNode }> = ({ info, badge }) => {
  const { t } = useT('agenda');
  const { event, isPast } = info;
  const { taskId, needsReview, taskDone, baseColor } = event.extendedProps;
  const color = (baseColor as string | undefined) || event.color || FALLBACK;
  const month = info.view.type === 'dayGridMonth';
  const minutes = event.start && event.end ? (event.end.getTime() - event.start.getTime()) / 60_000 : 60;
  // 54 px par heure : sous 50 minutes, une seule ligne tient.
  const roomy = !month && minutes >= 50;
  const tone = isPast ? 'text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]';

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${tone} ${month ? 'rounded-[5px] py-px pl-1.5 pr-0.5' : `rounded-[12px] pl-4 pr-3 ${roomy ? 'py-1.5' : 'flex items-center'}`}`}
      style={{ backgroundColor: `color-mix(in srgb, ${color} ${isPast ? 14 : 30}%, rgb(var(--color-background)))` }}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${month ? 'w-[3px]' : 'w-1'} ${isPast ? 'opacity-50' : ''}`} style={{ backgroundColor: color }} />
      <span className={`block min-w-0 truncate font-semibold ${titleClass(month, roomy)} ${taskId && !month ? 'pr-4' : ''}`}>
        {event.title || t('quickCreate.slot')}
      </span>
      {roomy && event.start && event.end && (
        <span className="block truncate text-label leading-snug opacity-85">
          {t('event.timeRange', { start: clock(event.start), end: clock(event.end) })}
        </span>
      )}
      {taskId && !month && <EventMarks needsReview={!!needsReview} taskDone={!!taskDone} badge={badge} />}
    </div>
  );
};

export default MobileEventBlock;
