import React from 'react';
import type { EventDisplayInfo } from '@fullcalendar/react';
import { formatTime } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { darkenForWhiteText } from '@/lib/category-colors';
import EventMarks from './EventMarks';

/** Sans couleur : l'aperçu de la création rapide, qui suit la catégorie choisie dans sa fiche. */
const FALLBACK = 'var(--cosmo-mirror-color, rgb(var(--color-accent-solid)))';
const clock = (date: Date) => formatTime(date, { hour: '2-digit', minute: '2-digit' });

/** Corps du titre : vue mois, bloc d'une ligne, bloc de plusieurs lignes. */
function titleClass(month: boolean, roomy: boolean): string {
  if (month) return 'text-caption leading-tight';
  return roomy ? 'text-body leading-snug' : 'text-label leading-none';
}

/** L'aplat d'un évènement à venir, assombri juste assez pour un titre blanc à 4,5:1. */
const solid = (color: string) => (color.startsWith('#') ? darkenForWhiteText(color) : color);

/**
 * Un évènement sur téléphone (maquette 394) : la couleur de sa catégorie en
 * aplat, titre blanc ; une fois passé, il s'éteint en gris et garde un filet. Le bloc FullCalendar reste transparent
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
  const tone = isPast ? 'text-[rgb(var(--color-text-muted))]' : 'text-white';

  return (
    <div
      className={`relative h-full w-full overflow-hidden ${tone} ${month ? 'rounded-[5px] py-px pl-1.5 pr-0.5' : `rounded-[12px] pl-4 pr-3 ${roomy ? 'py-1.5' : 'flex items-center'}`}`}
      style={{ backgroundColor: isPast ? 'rgb(var(--color-chip-page))' : solid(color) }}
    >
      {isPast && <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${month ? 'w-[3px]' : 'w-1'} opacity-60`} style={{ backgroundColor: color }} />}
      <span className={`block min-w-0 truncate font-semibold ${titleClass(month, roomy)} ${taskId && !month ? 'pr-4' : ''}`}>
        {event.title || t('quickCreate.slot')}
      </span>
      {roomy && event.start && event.end && (
        <span className="block truncate text-label leading-snug">
          {t('event.timeRange', { start: clock(event.start), end: clock(event.end) })}
        </span>
      )}
      {taskId && !month && <EventMarks needsReview={!!needsReview} taskDone={!!taskDone} badge={badge} />}
    </div>
  );
};

export default MobileEventBlock;
