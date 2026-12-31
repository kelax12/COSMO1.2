// Tête de l'agenda sur téléphone (mois, vues, bandeau de jours).
// L'habillage de la grille est dans `mobile-calendar.css`.
import React, { useLayoutEffect, useRef } from 'react';
import {
  addDays, differenceInCalendarDays, format, isSameDay, isSameYear, isToday, max, min, startOfWeek,
} from 'date-fns';
import { ChevronLeft, ChevronRight, ListChecks } from 'lucide-react';
import { AvatarMenuButton, CreateButton, Segmented, TouchTarget } from '@/components/mobile';
import { useT } from '@/i18n/useT';
import { MobileNextEvent } from './lazy-overlays';
import { formatDate, getDateLocale } from '@/i18n/format';

export type MobileView = 'timeGridDay' | 'timeGrid2Day' | 'dayGridMonth';

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** Les sept initiales, dans l'ordre de la langue (lundi ou dimanche d'abord). */
export const WeekdayLetters: React.FC = () => {
  const first = startOfWeek(new Date(), { locale: getDateLocale() });
  return (
    <div aria-hidden="true" className="grid grid-cols-7 text-center text-[0.75rem] font-medium text-[rgb(var(--color-text-muted))]">
      {Array.from({ length: 7 }, (_, i) => <span key={i}>{format(addDays(first, i), 'EEEEE', { locale: getDateLocale() })}</span>)}
    </div>
  );
};

interface MobileAgendaHeaderProps {
  currentDate: Date;
  viewMode: MobileView;
  showTaskSidebar: boolean;
  onToggleSidebar: () => void;
  onSetView: (v: MobileView) => void;
  /** Mois d'à côté, en vue Mois. */
  onStep: (direction: 1 | -1) => void;
}

/**
 * Une seule rangée : mois, choix de vue, tâches à planifier. La vue Mois ajoute
 * la sienne pour passer d'un mois à l'autre.
 */
const MobileAgendaHeaderBase: React.FC<MobileAgendaHeaderProps> = ({
  currentDate, viewMode, showTaskSidebar, onToggleSidebar, onSetView, onStep,
}) => {
  const { t } = useT('agenda');
  const isMonthView = viewMode === 'dayGridMonth';
  const month = capital(format(currentDate, 'MMMM yyyy', { locale: getDateLocale() }));
  const short = capital(format(currentDate, isSameYear(currentDate, new Date()) ? 'MMM' : 'MMM yy', { locale: getDateLocale() }));

  return (
    <div className="m-on-tone shrink-0 px-gutter pt-2 md:hidden">
      <header className="flex items-center gap-2 py-1">
        <AvatarMenuButton />
        <h1 aria-label={month} className="min-w-0 flex-1 truncate text-title max-[359px]:sr-only font-bold text-[rgb(var(--color-text-primary))]">{short}</h1>
        <div className="shrink-0" data-tutorial-id="agenda-mobile-view-switcher">
          <Segmented
            ariaLabel={t('view.aria')}
            value={viewMode}
            onChange={onSetView}
            options={[
              { value: 'timeGridDay', label: t('view.day') },
              { value: 'timeGrid2Day', label: t('view.twoDays') },
              { value: 'dayGridMonth', label: t('view.month') },
            ]}
          />
        </div>
        <TouchTarget
          onClick={onToggleSidebar}
          data-tutorial-id="agenda-mobile-tasks-toggle"
          aria-label={t('nav.tasks')}
          aria-expanded={showTaskSidebar}
          aria-haspopup="dialog"
          className="-mx-1.5 text-[rgb(var(--color-text-primary))]"
        >
          <ListChecks size={22} aria-hidden="true" />
        </TouchTarget>
        <CreateButton />
      </header>
      {isMonthView && (
        <div className="flex items-center justify-center gap-4 pt-1 text-[rgb(var(--color-text-primary))]">
          <TouchTarget aria-label={t('nav.prevPeriod')} onClick={() => onStep(-1)}><ChevronLeft size={20} aria-hidden="true" /></TouchTarget>
          <span aria-hidden="true" className="min-w-36 text-center text-body font-semibold">{month}</span>
          <TouchTarget aria-label={t('nav.nextPeriod')} onClick={() => onStep(1)}><ChevronRight size={20} aria-hidden="true" /></TouchTarget>
        </div>
      )}
    </div>
  );
};

export const MobileAgendaHeader = React.memo(MobileAgendaHeaderBase);

interface MobileDayStripProps {
  selectedDate: Date;
  onSelectDate: (date: Date) => void;
  /** Jours affichés par la grille : 2 en vue 2 jours. */
  span: 1 | 2;
}

/** Jours défilants, d'il y a trois jours à trois mois, élargis au jour choisi s'il est ailleurs. */
const MobileDayStripBase: React.FC<MobileDayStripProps> = ({ selectedDate, onSelectDate, span }) => {
  const { t } = useT('agenda');
  const selectedRef = useRef<HTMLButtonElement>(null);
  const today = new Date();
  const first = addDays(min([today, selectedDate]), -3);
  const last = max([addDays(today, 90), addDays(selectedDate, 14)]);
  const days = Array.from({ length: differenceInCalendarDays(last, first) + 1 }, (_, i) => addDays(first, i));

  // Le jour choisi reste à l'écran, trois jours après le bord gauche.
  const selectedKey = format(selectedDate, 'yyyy-MM-dd');
  useLayoutEffect(() => {
    const button = selectedRef.current;
    const scroller = button?.parentElement;
    if (button && scroller) scroller.scrollLeft = button.offsetLeft - scroller.offsetLeft - 3 * button.offsetWidth;
  }, [selectedKey]);

  return (
    <>
    <div className="m-on-tone flex items-center pb-4 pt-1.5">
      <div className="flex min-w-0 flex-1 overflow-x-auto overscroll-x-contain px-2 hide-scrollbar">
        {days.map((day) => {
          const distance = differenceInCalendarDays(day, selectedDate);
          const selected = distance === 0;
          return (
            <button
              key={format(day, 'yyyy-MM-dd')}
              ref={selected ? selectedRef : undefined}
              type="button"
              aria-pressed={selected}
              aria-current={isToday(day) ? 'date' : undefined}
              onClick={() => onSelectDate(day)}
              className={`relative flex min-w-[50px] shrink-0 flex-col items-center gap-0.5 rounded-[18px] pb-2 pt-2 transition-colors ${
                // Le jour choisi est du papier posé sur l'aplat : couleurs inversées.
                selected ? 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--color-background))]'
                  : distance > 0 && distance < span ? 'bg-[rgb(var(--color-chip-page))]' : ''
              }`}
            >
              {/* La date complète se lit, l'abrégé se voit (WCAG 2.5.3). */}
              <span className="sr-only">{formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
              <span aria-hidden="true" className="text-caption font-medium">
                {format(day, 'EEE', { locale: getDateLocale() })}
              </span>
              <span
                aria-hidden="true"
                // Aujourd'hui, quand on regarde un autre jour : souligné.
                className={`font-hero text-title font-bold leading-tight tabular-nums ${isToday(day) && !selected ? 'underline decoration-2 underline-offset-4' : ''}`}
              >
                {day.getDate()}
              </span>
            </button>
          );
        })}
      </div>
      {!isSameDay(selectedDate, today) && (
        <button
          type="button"
          onClick={() => onSelectDate(new Date())}
          className="min-h-touch shrink-0 border-l border-[rgb(var(--color-border))] px-3 text-label font-semibold text-[rgb(var(--color-accent))]"
        >
          {t('nav.today')}
        </button>
      )}
    </div>
    {span === 1 && isToday(selectedDate) && <MobileNextEvent />}
    </>
  );
};

export const MobileDayStrip = React.memo(MobileDayStripBase);
