import React, { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { SectionLink, SectionTitle } from '@/components/mobile';
import { isEventPast } from '@/components/today-moments.helpers';
import { useCategories } from '@/modules/categories';
import type { CalendarEvent } from '@/modules/events';
import { categoryColorSet, displayCategoryColor } from '@/lib/category-colors';
import { formatDurationMinutes } from '@/lib/duration';
import { formatTime } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { EmptyLine, HomeCard, ROW_LINE, RowsSkeleton } from './home-parts';

const minutesOf = (event: CalendarEvent) =>
  (new Date(event.end).getTime() - new Date(event.start).getTime()) / 60_000;

const HomeAgenda: React.FC<{ events: CalendarEvent[]; isLoading: boolean }> = ({ events, isLoading }) => {
  const { t } = useT('dashboard');
  const { t: tCommon } = useT('common');
  const navigate = useNavigate();
  const { data: categories = [] } = useCategories();
  const colors = useMemo(() => categoryColorSet(categories), [categories]);
  const now = new Date();
  const today = now.toLocaleDateString('en-CA');
  const todays = events
    .filter((event) => new Date(event.start).toLocaleDateString('en-CA') === today)
    .sort((a, b) => a.start.localeCompare(b.start));

  return (
    // Masqué par la garde visuelle : ce qui est passé dépend de l'HEURE du run.
    <section data-testid="dashboard-summary">
      <SectionTitle
        title={tCommon('nav.agenda')}
        action={<SectionLink onClick={() => navigate('/agenda')}>{t('home.open')}</SectionLink>}
      />
      <HomeCard>
        {isLoading && todays.length === 0 && <RowsSkeleton rows={2} />}
        {!isLoading && todays.length === 0 && <EmptyLine>{t('home.noEvent')}</EmptyLine>}
        <ul>
          {todays.map((event, index) => {
            const past = isEventPast(event, now);
            const tone = past ? 'text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-primary))]';
            return (
              <li key={event.id} className={index > 0 ? ROW_LINE : ''}>
                <button type="button" onClick={() => navigate('/agenda')} className="flex min-h-[54px] w-full items-center gap-3.5 pr-4 text-left">
                  <span className={`w-11 shrink-0 text-body tabular-nums ${past ? '' : 'font-semibold'} ${tone}`}>
                    {formatTime(new Date(event.start), { hour: '2-digit', minute: '2-digit' })}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`h-[26px] w-1 shrink-0 rounded-sm ${past ? 'opacity-45' : ''}`}
                    style={{ backgroundColor: displayCategoryColor(event.color, colors) }}
                  />
                  <span className={`min-w-0 flex-1 truncate text-body font-medium ${tone}`}>{event.title}</span>
                  <span className="shrink-0 text-label text-[rgb(var(--color-text-muted))]">{formatDurationMinutes(minutesOf(event))}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </HomeCard>
    </section>
  );
};

export default HomeAgenda;
