import React from 'react';
import { useNavigate } from 'react-router';
import { isEventPast } from '@/components/today-moments.helpers';
import type { CalendarEvent } from '@/modules/events';
import { formatDurationMinutes } from '@/lib/duration';
import { formatTime } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { EmptyLine, HomeBlock, ROW_LINE, RowsSkeleton } from './home-parts';

const minutesOf = (event: CalendarEvent) =>
  (new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000;

const HomeAgenda: React.FC<{ events: CalendarEvent[]; isLoading: boolean }> = ({ events, isLoading }) => {
  const { t } = useT('dashboard');
  const { t: tCommon } = useT('common');
  const navigate = useNavigate();
  const now = new Date();
  const today = now.toLocaleDateString('en-CA');
  const todays = events
    .filter((event) => new Date(event.start).toLocaleDateString('en-CA') === today)
    .sort((a, b) => a.start.localeCompare(b.start));

  return (
    // `data-testid` masqué par la garde visuelle : ce qui est passé dépend de l'HEURE du run.
    <HomeBlock tone="agenda" title={tCommon('nav.agenda')} onOpen={() => navigate('/agenda')} data-testid="dashboard-summary">
      {isLoading && todays.length === 0 && <RowsSkeleton rows={2} />}
      {!isLoading && todays.length === 0 && <EmptyLine>{t('home.noEvent')}</EmptyLine>}
      <ul>
        {todays.map((event, index) => {
          const past = isEventPast(event, now);
          return (
            <li key={event.id} className={index > 0 ? ROW_LINE : ''}>
              {/* Passé : l'heure s'allège et la ligne recule, sans passer sous 4,5:1. ❌ La barrer : elle se lirait annulée. */}
              <button type="button" onClick={() => navigate('/agenda')} className={`flex min-h-[54px] w-full items-center gap-3 text-left ${past ? 'opacity-85' : ''}`}>
                <span className={`w-[3.6rem] shrink-0 tabular-nums ${past ? 'text-body' : 'font-hero text-title font-bold tracking-[-0.03em]'}`}>
                  {formatTime(new Date(event.start), { hour: '2-digit', minute: '2-digit' })}
                </span>
                <span className={`min-w-0 flex-1 truncate text-body ${past ? '' : 'font-semibold'}`}>{event.title}</span>
                <span className="shrink-0 text-label">{formatDurationMinutes(minutesOf(event))}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </HomeBlock>
  );
};

export default HomeAgenda;
