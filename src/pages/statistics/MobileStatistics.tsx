import React from 'react';
import { ProgressTrack, SectionTitle, Segmented } from '@/components/mobile';
import type { WorkTimeBucket } from '@/modules/stats';
import type { CalendarEvent } from '@/modules/events';
import { formatDurationMinutes } from '@/lib/duration';
import { useT } from '@/i18n/useT';
import { periodDelta } from './period-delta';
import { timeByEventColor } from './agenda-time';
import type { TimePeriod } from './types';

/** Quatre papiers sur le violet, du plus clair au plus dense : le module le plus lourd a le plus clair. */
const TILES = [
  'bg-white text-[#2a0f86]',
  'bg-[#d3c5ff] text-[#2a0f86]',
  'bg-[#a88bff] text-[#1a0b52]',
  'bg-[#3c1aa8] text-white',
];

const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);

interface OverviewProps {
  period: TimePeriod;
  periods: { id: TimePeriod; label: string }[];
  onPeriod: (period: TimePeriod) => void;
  /** « 7 derniers jours », etc. */
  periodLabel: string;
  /** Période choisie et période précédente de même longueur (mêmes totaux que la synthèse desktop). */
  pair?: WorkTimeBucket[];
}

/** Tête de la page Statistiques sur téléphone : la période, son total, et ce qui le compose. */
export const MobileOverview: React.FC<OverviewProps> = ({ period, periods, onPeriod, periodLabel, pair = [] }) => {
  const [current, previous] = pair as (WorkTimeBucket | undefined)[];
  const { t } = useT('statistics');
  const { t: tNav } = useT('common');
  const total = current?.totalTime ?? 0;
  const delta = periodDelta(total, previous?.totalTime ?? 0);
  const parts = [
    { id: 'tasks', label: t('breakdown.tasks'), time: current?.tasksTime ?? 0 },
    { id: 'agenda', label: t('breakdown.agenda'), time: current?.eventsTime ?? 0 },
    { id: 'habits', label: t('breakdown.habits'), time: current?.habitsTime ?? 0 },
    { id: 'okr', label: tNav('nav.objectives'), time: current?.okrTime ?? 0 },
  ].sort((a, b) => b.time - a.time);

  const shown = parts.filter((part) => part.time > 0);
  // Deux rangées : les deux plus lourds en haut, le reste dessous. L'aire suit le temps.
  const rows = [shown.slice(0, 2), shown.slice(2)].filter((row) => row.length > 0);

  return (
    <div className="m-on-tone pb-5">
      <Segmented
        ariaLabel={t('periods.aria')}
        className="mt-2 flex w-full"
        value={period}
        onChange={onPeriod}
        options={periods.map(({ id, label }) => ({ value: id, label }))}
      />
      <p className="mt-5 text-body font-medium">
        {periodLabel.charAt(0).toLocaleUpperCase() + periodLabel.slice(1)}
      </p>
      {current ? (
        <p className="m-figure-lg mt-1 tabular-nums">{formatDurationMinutes(total)}</p>
      ) : (
        <div aria-hidden="true" className="mt-1 h-20 w-56 animate-pulse rounded-card bg-[rgb(var(--color-chip-bg))]" />
      )}
      <p className="mt-2 text-body font-medium">
        {delta.kind === 'none' ? t('delta.noBase')
          : delta.kind === 'same' ? t('delta.same')
            : t(delta.kind === 'up' ? 'delta.up' : 'delta.down', { pct: delta.pct })}
      </p>
      {shown.length > 0 && (
        <div className="-mx-1 mt-5 flex h-[23rem] flex-col gap-1.5">
          {rows.map((row, line) => (
            // `min-*` : un module à 2 % reste lisible, au prix d'une aire un peu généreuse.
            <ul key={line} className="flex min-h-[6.25rem] gap-1.5" style={{ flexGrow: row.reduce((sum, part) => sum + part.time, 0), flexBasis: 0 }}>
              {row.map((part, column) => (
                <li
                  key={part.id}
                  className={`flex min-w-[6.75rem] flex-col justify-between overflow-hidden rounded-[26px] px-[18px] py-4 ${TILES[line * 2 + column]}`}
                  style={{ flexGrow: part.time, flexBasis: 0 }}
                >
                  <span className="truncate text-label font-medium">{part.label}</span>
                  <span>
                    <span className={`block whitespace-nowrap font-hero font-bold leading-none tracking-[-0.04em] tabular-nums ${line === 0 ? 'text-display' : 'text-title'}`}>
                      {formatDurationMinutes(part.time)}
                    </span>
                    <span className="mt-1 block text-label tabular-nums">{percent(part.time, total)} %</span>
                  </span>
                </li>
              ))}
            </ul>
          ))}
        </div>
      )}
    </div>
  );
};

/** Temps d'agenda de la période, par catégorie, dans la couleur de chacune. */
export const MobileAgendaByCategory: React.FC<{
  events: CalendarEvent[];
  categories: { color: string; name: string }[];
}> = ({ events, categories }) => {
  const { t } = useT('statistics');
  const rows = timeByEventColor(events, categories);
  const max = Math.max(...rows.map((row) => row.minutes), 1);
  return (
    <>
      <SectionTitle title={t('details.agendaByCategory')} />
      <div className="rounded-card bg-[rgb(var(--color-surface))] p-4">
        {rows.length === 0 && <p className="text-label text-[rgb(var(--color-text-muted))]">{t('details.noEvent')}</p>}
        <ul className="space-y-4">
          {rows.map((row) => (
            <li key={row.color}>
              <p className="mb-2 flex items-baseline gap-3 text-body text-[rgb(var(--color-text-primary))]">
                <span className="min-w-0 flex-1 truncate font-medium">{row.name}</span>
                <span className="shrink-0 font-semibold tabular-nums">{formatDurationMinutes(row.minutes)}</span>
              </p>
              <ProgressTrack value={(row.minutes / max) * 100} color={row.color} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
};
