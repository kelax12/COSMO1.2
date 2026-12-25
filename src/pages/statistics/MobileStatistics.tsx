import React from 'react';
import { ProgressTrack, SectionTitle, Segmented } from '@/components/mobile';
import type { WorkTimeBucket } from '@/modules/stats';
import type { CalendarEvent } from '@/modules/events';
import { formatDurationMinutes } from '@/lib/duration';
import { useT } from '@/i18n/useT';
import { periodDelta } from './period-delta';
import { timeByEventColor } from './agenda-time';
import type { TimePeriod } from './types';

/** Un seul bleu, quatre forces : le module le plus lourd a la plus pleine. */
const SHADES = [100, 68, 44, 26];
const shade = (rank: number) => `color-mix(in srgb, rgb(var(--color-accent)) ${SHADES[rank]}%, rgb(var(--color-background)))`;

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

  return (
    <>
      <Segmented
        ariaLabel={t('periods.aria')}
        className="mt-2 flex w-full"
        value={period}
        onChange={onPeriod}
        options={periods.map(({ id, label }) => ({ value: id, label }))}
      />
      <p className="mt-7 text-body font-medium text-[rgb(var(--color-text-primary))]">
        {periodLabel.charAt(0).toLocaleUpperCase() + periodLabel.slice(1)}
      </p>
      {current ? (
        <p className="mt-1 text-hero font-bold tabular-nums text-[rgb(var(--color-text-primary))]">{formatDurationMinutes(total)}</p>
      ) : (
        <div aria-hidden="true" className="mt-1 h-[2.9rem] w-40 animate-pulse rounded-row bg-[rgb(var(--color-chip-bg))]" />
      )}
      <p className="mt-1.5 text-label text-[rgb(var(--color-text-muted))]">
        {delta.kind === 'none' ? t('delta.noBase')
          : delta.kind === 'same' ? t('delta.same')
            : t(delta.kind === 'up' ? 'delta.up' : 'delta.down', { pct: delta.pct })}
      </p>
      <div aria-hidden="true" className="mb-2 mt-6 flex h-7 gap-[3px] overflow-hidden rounded-[7px]">
        {total > 0
          ? parts.map((part, rank) => part.time > 0 && (
            <span key={part.id} className="min-w-1" style={{ flexGrow: part.time, flexBasis: 0, backgroundColor: shade(rank) }} />
          ))
          : <span className="flex-1 bg-[rgb(var(--color-chip-bg))]" />}
      </div>
      <ul>
        {parts.map((part, rank) => (
          <li key={part.id} className={`flex min-h-[50px] items-center gap-3 text-body text-[rgb(var(--color-text-primary))] ${rank > 0 ? 'border-t border-[rgb(var(--color-border-muted))]' : ''}`}>
            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: shade(rank) }} />
            <span className="min-w-0 flex-1 truncate">{part.label}</span>
            <span className="font-semibold tabular-nums">{formatDurationMinutes(part.time)}</span>
            <span className="w-11 text-right text-label tabular-nums text-[rgb(var(--color-text-muted))]">{percent(part.time, total)} %</span>
          </li>
        ))}
      </ul>
    </>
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
