// ═══════════════════════════════════════════════════════════════════
// Vitrine du profil (mig. 270, maquettes 386, 387, 406).
//
// Ce que `get_profile` a laissé passer pour ce lecteur, rien d'autre : la RPC
// filtre, ce composant ne fait qu'afficher. Bureau : stats à gauche,
// habitudes, OKR et tâches faites à droite ; mobile : une colonne.
// Le propriétaire voit le niveau effectif de chaque élément.
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { formatDurationMinutes } from '@/lib/duration';
import { getLocalDateString } from '@/lib/workTimeCalculator';
import type { Profile, ProfileHabit, ProfileOKR, ProfileTask, Visibility } from '@/modules/profile';

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <section className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    <h2 className="text-sm font-semibold text-[rgb(var(--color-text-primary))] mb-3">{title}</h2>
    {children}
  </section>
);

export const LevelTag: React.FC<{ level: Visibility }> = ({ level }) => {
  const { t: tc } = useT('common');
  return (
    <span className="shrink-0 text-[11px] font-medium px-1.5 py-0.5 rounded-md bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))]">
      {tc(`visibility.${level}`)}
    </span>
  );
};

/** Coches des 12 dernières semaines, colonnes = semaines (lundi en haut). */
const HabitCalendar: React.FC<{ habit: ProfileHabit; today: Date }> = ({ habit, today }) => {
  const done = new Set(habit.calendar);
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const start = new Date(end);
  start.setDate(end.getDate() - 83);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  const weeks: { key: string; on: boolean; future: boolean }[][] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const week = [];
    for (let d = 0; d < 7; d++) {
      const key = getLocalDateString(cursor);
      week.push({ key, on: done.has(key), future: cursor > end });
      cursor.setDate(cursor.getDate() + 1);
    }
    weeks.push(week);
  }
  return (
    <div className="flex gap-[2px]" aria-hidden="true">
      {weeks.map((w) => (
        <div key={w[0].key} className="flex flex-col gap-[2px]">
          {w.map((c) => (
            <span
              key={c.key}
              className={`w-2 h-2 rounded-[2px] ${c.future ? 'invisible' : ''}`}
              style={{ backgroundColor: c.on ? habit.color : 'rgb(var(--color-hover))' }}
            />
          ))}
        </div>
      ))}
    </div>
  );
};

const HabitRow: React.FC<{ habit: ProfileHabit; isOwner: boolean; today: Date }> = ({ habit, isOwner, today }) => {
  const { t } = useT('profile');
  return (
    <li className="py-3 first:pt-0 last:pb-0 flex flex-col gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span className="text-lg leading-none" aria-hidden="true">{habit.icon}</span>
        <span className="font-medium text-[rgb(var(--color-text-primary))] truncate">{habit.name}</span>
        {isOwner && <span className="ml-auto"><LevelTag level={habit.visibility} /></span>}
      </div>
      <p className="text-xs text-[rgb(var(--color-text-secondary))] tabular-nums">
        {t('habit.streak', { current: habit.streakCurrent, best: habit.streakBest })}
        {habit.successRate30 !== null && <> · {t('habit.rate', { rate: habit.successRate30 })}</>}
      </p>
      <HabitCalendar habit={habit} today={today} />
    </li>
  );
};

const OkrRow: React.FC<{ okr: ProfileOKR; isOwner: boolean }> = ({ okr, isOwner }) => {
  const { t } = useT('profile');
  const pct = Math.max(0, Math.min(100, Math.round(okr.progress)));
  return (
    <li className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2 min-w-0">
        <span className="font-medium text-[rgb(var(--color-text-primary))] truncate">{okr.title}</span>
        {isOwner && <span className="ml-auto"><LevelTag level={okr.effective} /></span>}
      </div>
      <div className="mt-2 h-1.5 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden" aria-hidden="true">
        <div className="h-full rounded-full bg-[rgb(var(--color-accent-solid))]" style={{ width: `${pct}%` }} />
      </div>
      <p className="mt-1.5 text-xs text-[rgb(var(--color-text-secondary))] tabular-nums">
        {t('okr.progress', { progress: pct })}
        {okr.endDate && <> · {t('okr.due', { date: formatDate(new Date(`${okr.endDate.slice(0, 10)}T12:00:00`), { day: 'numeric', month: 'short', year: 'numeric' }) })}</>}
      </p>
      {okr.keyResults.length > 0 && (
        <ul className="mt-2 space-y-1">
          {okr.keyResults.map((kr, i) => (
            <li key={i} className="flex justify-between gap-3 text-xs">
              <span className="truncate text-[rgb(var(--color-text-primary))]">{kr.title}</span>
              <span className="shrink-0 tabular-nums text-[rgb(var(--color-text-secondary))]">
                {kr.currentValue} / {kr.targetValue}{kr.unit ? ` ${kr.unit}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
};

const TaskRow: React.FC<{ task: ProfileTask; isOwner: boolean }> = ({ task, isOwner }) => (
  <li className="py-2 first:pt-0 last:pb-0 flex items-center gap-2 min-w-0">
    <span className="truncate text-[rgb(var(--color-text-primary))]">{task.name}</span>
    <span className="ml-auto shrink-0 text-xs text-[rgb(var(--color-text-muted))]">
      {formatDate(new Date(task.completedAt), { weekday: 'short', day: 'numeric' })}
    </span>
    {isOwner && <LevelTag level={task.effective} />}
  </li>
);

const Stat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
    <dt className="text-sm text-[rgb(var(--color-text-secondary))]">{label}</dt>
    <dd className="text-base font-semibold tabular-nums text-[rgb(var(--color-text-primary))]">{value}</dd>
  </div>
);

interface ProfileShowcaseProps {
  profile: Profile;
  now?: Date;
}

const ProfileShowcase: React.FC<ProfileShowcaseProps> = ({ profile, now }) => {
  const { t } = useT('profile');
  const today = now ?? new Date();
  const s = profile.weeklyStats;
  const stats: { label: string; value: string }[] = [];
  if (s?.tasksDone !== undefined) stats.push({ label: t('stats.tasks'), value: String(s.tasksDone) });
  if (s?.habitsDone !== undefined) {
    stats.push({ label: t('stats.habits'), value: s.habitsPlanned ? `${s.habitsDone} / ${s.habitsPlanned}` : String(s.habitsDone) });
  }
  if (s?.krAdvanced !== undefined) stats.push({ label: t('stats.kr'), value: String(s.krAdvanced) });
  if (s?.agendaMinutes !== undefined) stats.push({ label: t('stats.agenda'), value: formatDurationMinutes(s.agendaMinutes) });

  const empty = stats.length === 0 && profile.habits.length === 0 && profile.okrs.length === 0 && profile.tasks.length === 0;
  if (empty) {
    return (
      <p className="text-sm text-[rgb(var(--color-text-secondary))] text-center py-8">
        {profile.isOwner ? t('showcase.emptyOwner') : t('showcase.empty')}
      </p>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] items-start">
      <div className="space-y-4">
        {stats.length > 0 && (
          <Card title={t('stats.title')}>
            <dl className="divide-y divide-[rgb(var(--color-border-muted))]">
              {stats.map((st) => <Stat key={st.label} {...st} />)}
            </dl>
          </Card>
        )}
      </div>
      <div className="space-y-4 min-w-0">
        {profile.habits.length > 0 && (
          <Card title={t('habit.title')}>
            <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
              {profile.habits.map((h) => <HabitRow key={h.id} habit={h} isOwner={profile.isOwner} today={today} />)}
            </ul>
          </Card>
        )}
        {profile.okrs.length > 0 && (
          <Card title={t('okr.title')}>
            <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
              {profile.okrs.map((o) => <OkrRow key={o.id} okr={o} isOwner={profile.isOwner} />)}
            </ul>
          </Card>
        )}
        {profile.tasks.length > 0 && (
          <Card title={t('task.title')}>
            <ul className="divide-y divide-[rgb(var(--color-border-muted))]">
              {profile.tasks.map((tk) => <TaskRow key={tk.id} task={tk} isOwner={profile.isOwner} />)}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
};

export default ProfileShowcase;
