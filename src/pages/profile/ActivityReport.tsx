// ═══════════════════════════════════════════════════════════════════
// Rendu de « Votre activité » (revue d'Axel, 2026-12-12).
//
// Propre au profil : le rapport hebdo partagé (`WeeklyReportView`, pages
// /hebdo) garde son aspect. Trois cartes (tâches terminées, habitudes tenues,
// OKR en cours), tableau d'habitudes en jaune dans une carte, OKR en barre à
// deux tons : acquis au début de la semaine, gagné pendant (reconstruit depuis
// `kr_completions`, cf. `okr-progress.ts`).
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { useT } from '@/i18n/useT';
import { habitRate, type WeeklySnapshot } from '@/modules/weekly-share';

/** Jaune des habitudes, celui de la navigation et du tableau de bord. */
const HABIT_YELLOW = '#eab308';

export interface ActivityOkr {
  id: string;
  title: string;
  /** Avancement à la fin de la semaine affichée, 0–100. */
  progress: number;
  /** Avancement déjà acquis au début de la semaine, 0–100. */
  before: number;
}

const Card: React.FC<{ title?: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    {title && <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{title}</h2>}
    {children}
  </section>
);

const Stat: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
    <div className="text-3xl font-bold tabular-nums text-[rgb(var(--color-text-primary))]">{value}</div>
    <div className="text-sm text-[rgb(var(--color-text-secondary))]">{label}</div>
  </div>
);

const HabitBoard: React.FC<{ snapshot: WeeklySnapshot }> = ({ snapshot }) => {
  const { t } = useT('weeklyShare');
  const days = t('dayInitials').split(',');
  return (
    <Card title={t('habitsBoard')}>
      {snapshot.habits.length === 0 ? (
        <p className="text-sm text-[rgb(var(--color-text-secondary))]">{t('noHabits')}</p>
      ) : (
        <table className="w-full border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th className="sr-only">{t('habitsBoard')}</th>
              {days.map((d, i) => (
                <th key={i} className="w-9 text-center font-medium text-[rgb(var(--color-text-secondary))]">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {snapshot.habits.map((h, r) => (
              <tr key={r}>
                <td className="truncate pr-2 text-[rgb(var(--color-text-primary))]">{h.name ?? t('habitFallback', { n: r + 1 })}</td>
                {h.days.map((done, i) => (
                  <td key={i} className="text-center">
                    <span
                      className="inline-block h-7 w-7 rounded-md"
                      style={{ backgroundColor: done ? HABIT_YELLOW : 'rgb(var(--color-hover))' }}
                      aria-label={done ? '✓' : '·'}
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
};

const OkrBars: React.FC<{ okrs: readonly ActivityOkr[] }> = ({ okrs }) => {
  const { t } = useT('profile');
  return (
    <Card title={t('okr.title')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-4 text-xs text-[rgb(var(--color-text-secondary))]">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[rgb(var(--color-accent-solid)/0.45)]" aria-hidden="true" />
          {t('activity.okrBefore')}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[rgb(var(--color-accent-solid))]" aria-hidden="true" />
          {t('activity.okrGained')}
        </span>
      </div>
      <ul className="space-y-4">
        {okrs.map((o) => {
          const gained = o.progress - o.before;
          return (
            <li key={o.id} className="space-y-1.5">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="min-w-0 truncate font-medium text-[rgb(var(--color-text-primary))]">{o.title}</span>
                <span className="shrink-0 tabular-nums text-xs text-[rgb(var(--color-text-secondary))]">
                  {gained > 0 && <span className="mr-2 font-semibold text-[rgb(var(--color-accent))]">+{gained} %</span>}
                  {o.progress} %
                </span>
              </div>
              <div
                className="flex h-2 w-full overflow-hidden rounded-full bg-[rgb(var(--color-hover))]"
                role="img"
                aria-label={t('activity.okrAria', { total: o.progress, gained })}
              >
                <div className="h-full bg-[rgb(var(--color-accent-solid)/0.45)]" style={{ width: `${o.before}%` }} />
                <div className="h-full bg-[rgb(var(--color-accent-solid))]" style={{ width: `${gained}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </Card>
  );
};

const ActivityReport: React.FC<{ snapshot: WeeklySnapshot; okrs: readonly ActivityOkr[] }> = ({ snapshot, okrs }) => {
  const { t } = useT('weeklyShare');
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Stat value={String(snapshot.tasksCompleted)} label={t('statTasksDone')} />
        <Stat value={`${habitRate(snapshot)} %`} label={t('statHabits')} />
        <Stat value={String(okrs.length)} label={t('statOkrs')} />
      </div>
      <HabitBoard snapshot={snapshot} />
      {okrs.length > 0 && <OkrBars okrs={okrs} />}
    </div>
  );
};

export default ActivityReport;
