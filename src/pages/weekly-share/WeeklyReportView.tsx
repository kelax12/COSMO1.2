// Rendu du rapport hebdo, partagé par la page de l'auteur et la page publique.
import React from 'react';
import type { WeeklySnapshot } from '@/modules/weekly-share';
import { habitRate } from '@/modules/weekly-share';
import { useT } from '@/i18n/useT';

const Stat: React.FC<{ value: string; label: string }> = ({ value, label }) => (
  <div className="rounded-xl border border-border bg-card p-4">
    <div className="text-3xl font-bold text-foreground">{value}</div>
    <div className="text-sm text-muted-foreground">{label}</div>
  </div>
);

const WeeklyReportView: React.FC<{ snapshot: WeeklySnapshot }> = ({ snapshot }) => {
  const { t } = useT('weeklyShare');
  const days = t('dayInitials').split(',');
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat value={String(snapshot.tasksCompleted)} label={t('statTasksDone')} />
        <Stat value={String(snapshot.tasksCreated)} label={t('statTasksCreated')} />
        <Stat value={`${habitRate(snapshot)} %`} label={t('statHabits')} />
        <Stat value={String(snapshot.okrs.length)} label={t('statOkrs')} />
      </div>

      <section aria-labelledby="weekly-habits">
        <h2 id="weekly-habits" className="mb-3 text-lg font-semibold text-foreground">{t('habitsBoard')}</h2>
        {snapshot.habits.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('noHabits')}</p>
        ) : (
          <table className="w-full border-separate border-spacing-1 text-sm">
            <thead>
              <tr>
                <th className="sr-only">{t('habitsBoard')}</th>
                {days.map((d, i) => (
                  <th key={i} className="w-9 text-center font-medium text-muted-foreground">{d}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {snapshot.habits.map((h, r) => (
                <tr key={r}>
                  <td className="truncate pr-2 text-foreground">{h.name ?? t('habitFallback', { n: r + 1 })}</td>
                  {h.days.map((done, i) => (
                    <td key={i} className="text-center">
                      <span
                        className="inline-block h-7 w-7 rounded-md"
                        style={{ backgroundColor: done ? h.color : 'hsl(var(--muted))' }}
                        aria-label={done ? '✓' : '·'}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {snapshot.okrs.length > 0 && (
        <section className="space-y-2">
          {snapshot.okrs.map((o, i) => (
            <div key={i}>
              <div className="flex justify-between text-sm text-foreground">
                <span>{o.title ?? t('okrFallback', { n: i + 1 })}</span>
                <span>{o.progress} %</span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div className="h-2 rounded-full bg-primary" style={{ width: `${o.progress}%` }} />
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
};

export default WeeklyReportView;
