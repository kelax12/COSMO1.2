// Tête de l'agenda sur téléphone (mois, vues, bandeau de jours) et habillage de
// la grille FullCalendar mobile.
import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  addDays, addMonths, addWeeks, differenceInCalendarDays, format, isSameDay, isSameMonth, isSameYear, isToday,
  startOfMonth, startOfWeek,
} from 'date-fns';
import { ChevronDown, ChevronLeft, ChevronRight, ListChecks } from 'lucide-react';
import { MobileHeader, Segmented, TouchTarget } from '@/components/mobile';
import { useT } from '@/i18n/useT';
import { formatDate, getDateLocale } from '@/i18n/format';

export type MobileView = 'timeGridDay' | 'timeGrid2Day' | 'dayGridMonth';

export const mobileCalendarStyles = `
  .mobile-calendar .cosmo-fc {
    --fc-classic-background: transparent;
    --fc-classic-border: rgb(var(--color-border-muted));
    --fc-classic-today: transparent;
  }
  .mobile-calendar .cosmo-fc-slot-header-inner {
    font-size: 12px !important;
    padding: 0 8px 0 4px !important;
    margin-top: 0 !important;
    color: rgb(var(--color-text-muted));
    /* L'heure se lit SUR son trait, pas dans la case qui suit. */
    transform: translateY(-50%);
  }
  .mobile-calendar .cosmo-fc-slot-header { border-top-color: transparent !important; }
  .mobile-calendar * { -ms-overflow-style: none; scrollbar-width: none; }
  .mobile-calendar *::-webkit-scrollbar { display: none; }
  .mobile-calendar .cosmo-fc-slot-minor { border-top-color: transparent !important; }
  .mobile-calendar .cosmo-fc-today .cosmo-fc-day-number { color: rgb(var(--color-accent)); font-weight: 700; }
  /* « Maintenant » en accent : le rouge est réservé au retard et à l'irréversible. */
  .mobile-calendar .cosmo-fc-now-line {
    border-color: rgb(var(--color-accent)) !important;
    border-width: 2px 0 0 !important;
  }
  .mobile-calendar .cosmo-fc-now-arrow {
    width: auto !important; height: auto !important; margin: 0 !important; border: 0 !important;
    inset-inline: 4px auto !important;
    transform: translateY(-50%);
    padding: 2px 6px !important;
    border-radius: 7px !important;
    background: rgb(var(--color-accent)) !important;
    color: rgb(var(--color-background));
    font-size: 12px; font-weight: 700; line-height: 1.25;
  }
  /* La teinte est portée par le contenu (\`MobileEventBlock\`). */
  .mobile-calendar .cosmo-fc-event.cosmo-event-tinted {
    background-color: transparent !important;
    border-color: transparent !important;
    box-shadow: none !important;
  }
  .mobile-calendar .cosmo-fc-event.event-conflict { box-shadow: inset 0 0 0 1.5px rgb(var(--color-danger-text)) !important; }
`;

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
  /** Mois d'à côté en vue Mois, semaine d'à côté ailleurs : le chemin sans geste du bandeau. */
  onStep: (direction: 1 | -1) => void;
  onToday: () => void;
}

const MobileAgendaHeaderBase: React.FC<MobileAgendaHeaderProps> = ({
  currentDate, viewMode, showTaskSidebar, onToggleSidebar, onSetView, onStep, onToday,
}) => {
  const { t } = useT('agenda');
  const now = new Date();
  const title = capital(format(currentDate, isSameYear(currentDate, now) ? 'MMMM' : 'MMM yyyy', { locale: getDateLocale() }));
  const atToday = viewMode === 'dayGridMonth' ? isSameMonth(currentDate, now) : isToday(currentDate);

  return (
    <div className="shrink-0 px-gutter pt-2 md:hidden">
      <MobileHeader
        title={title}
        actions={<>
          {!atToday && (
            <button type="button" onClick={onToday} className="min-h-touch px-2 text-label font-semibold text-[rgb(var(--color-accent))]">
              {t('nav.today')}
            </button>
          )}
          <TouchTarget
            onClick={onToggleSidebar}
            data-tutorial-id="agenda-mobile-tasks-toggle"
            aria-label={t('nav.tasks')}
            aria-expanded={showTaskSidebar}
            aria-haspopup="dialog"
            className="-mr-2.5 text-[rgb(var(--color-text-primary))]"
          >
            <ListChecks size={22} aria-hidden="true" />
          </TouchTarget>
        </>}
      />
      <div className="-mx-2.5 mt-1 flex items-center">
        <TouchTarget aria-label={t('nav.prevPeriod')} onClick={() => onStep(-1)}><ChevronLeft size={20} aria-hidden="true" /></TouchTarget>
        <div className="min-w-0 flex-1" data-tutorial-id="agenda-mobile-view-switcher"><Segmented
          ariaLabel={t('view.aria')}
          className="flex w-full"
          value={viewMode}
          onChange={onSetView}
          options={[
            { value: 'timeGridDay', label: t('view.day') },
            { value: 'timeGrid2Day', label: t('view.twoDays') },
            { value: 'dayGridMonth', label: t('view.month') },
          ]}
        /></div>
        <TouchTarget aria-label={t('nav.nextPeriod')} onClick={() => onStep(1)}><ChevronRight size={20} aria-hidden="true" /></TouchTarget>
      </div>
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

const MobileDayStripBase: React.FC<MobileDayStripProps> = ({ selectedDate, onSelectDate, span }) => {
  const { t } = useT('agenda');
  const [expanded, setExpanded] = useState(false);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const locale = getDateLocale();

  // Trois pages, celle du milieu contient toujours le jour choisi : balayer
  // déplace le jour d'une semaine (ou d'un mois), puis le bandeau se recentre.
  const pages = [-1, 0, 1].map((offset) => {
    const target = expanded ? addMonths(selectedDate, offset) : addWeeks(selectedDate, offset);
    const first = startOfWeek(expanded ? startOfMonth(target) : target, { locale });
    return { target, days: Array.from({ length: expanded ? 42 : 7 }, (_, i) => addDays(first, i)) };
  });

  const dayKey = format(selectedDate, 'yyyy-MM-dd');
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const center = () => { scroller.scrollLeft = scroller.clientWidth; };
    center();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(center);
    observer.observe(scroller);
    return () => { observer.disconnect(); clearTimeout(settle.current); };
  }, [dayKey, expanded]);

  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const scroller = scrollerRef.current;
      if (!scroller?.clientWidth) return;
      const page = Math.round(scroller.scrollLeft / scroller.clientWidth);
      if (page !== 1 && pages[page]) onSelectDate(pages[page].target);
    }, 90);
  };

  const label = t(expanded ? 'nav.collapseWeek' : 'nav.expandMonth');
  return (
    <div className="pt-2.5">
      <div className="px-gutter"><WeekdayLetters /></div>
      <div ref={scrollerRef} onScroll={onScroll} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain hide-scrollbar">
        {pages.map(({ target, days }, page) => (
          <div key={page} inert={page !== 1} className="grid w-full shrink-0 snap-center snap-always grid-cols-7 px-gutter">
            {days.map((day) => {
              const distance = differenceInCalendarDays(day, selectedDate);
              const selected = isSameDay(day, page === 1 ? selectedDate : target);
              const alsoShown = page === 1 && distance > 0 && distance < span;
              return (
                <button
                  key={format(day, 'yyyy-MM-dd')}
                  type="button"
                  aria-label={formatDate(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                  aria-pressed={selected}
                  aria-current={isToday(day) ? 'date' : undefined}
                  onClick={() => { setExpanded(false); onSelectDate(day); }}
                  className={`flex min-h-touch items-center justify-center ${expanded && !isSameMonth(day, target) ? 'opacity-35' : ''}`}
                >
                  <span
                    className={`flex size-[38px] items-center justify-center rounded-full text-headline font-semibold tabular-nums ${
                      selected
                        ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]'
                        : `${alsoShown ? 'bg-[rgb(var(--color-chip-bg))]' : ''} ${isToday(day) ? 'text-[rgb(var(--color-accent))]' : 'text-[rgb(var(--color-text-primary))]'}`
                    }`}
                  >
                    {day.getDate()}
                  </span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        aria-label={label}
        className="relative mx-auto flex h-7 w-16 items-center justify-center text-[rgb(var(--color-text-muted))] before:absolute before:inset-x-0 before:bottom-0 before:h-11 before:content-['']"
      >
        <ChevronDown size={20} aria-hidden="true" className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`} />
      </button>
    </div>
  );
};

export const MobileDayStrip = React.memo(MobileDayStripBase);
