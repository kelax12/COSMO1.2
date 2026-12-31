import React, { useState } from 'react';
import { Check } from 'lucide-react';
import HabitActionsMenu from '@/components/HabitActionsMenu';
import HabitModal from '@/components/HabitModal';
import { haptic } from '@/components/mobile';
import { useDeleteHabit, useRestoreHabit, useToggleHabitCompletion, type Habit } from '@/modules/habits';
import { isHabitScheduledOn } from '@/modules/habits/schedule';
import { habitStreak } from '@/modules/habits/streak';
import { useHabitPauses } from '@/lib/hooks/use-habit-pauses';
import { formatDurationMinutes } from '@/lib/duration';
import { showUndoToast } from '@/lib/undo-toast';
import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';

interface Day {
  key: string;
  /** Initiale du jour, sous la barre de la semaine. */
  letter: string;
  number: number;
  label: string;
}

/** Les sept derniers jours, aujourd'hui en dernier. Clés LOCALES, celles de `completions`. */
function lastSevenDays(): Day[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return {
      key: date.toLocaleDateString('en-CA'),
      letter: formatDate(date, { weekday: 'narrow' }),
      number: date.getDate(),
      label: `${formatDate(date, { weekday: 'short' })} ${date.getDate()}`,
    };
  });
}

interface CheckProps {
  name: string;
  day: Day;
  done: boolean;
  scheduled: boolean;
  onToggle: () => void;
}

/** Un jour passé : petite case datée, sur une cible de 44 px de haut. */
const PastDay: React.FC<CheckProps> = ({ name, day, done, scheduled, onToggle }) => {
  const { t } = useT('habits');
  const blocked = !scheduled && !done;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      disabled={blocked}
      onClick={onToggle}
      aria-label={t(blocked ? 'schedule.notScheduled' : 'table.dayCell', { name, date: day.label })}
      className="flex h-11 min-w-0 items-center px-[2.5px]"
    >
      <span
        className={`flex h-[26px] w-full items-center justify-center rounded-lg text-label font-medium tabular-nums transition-colors duration-200 ${
          done
            ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]'
            : `bg-[rgb(var(--color-chip-page))] text-[rgb(var(--color-text-muted))] ${blocked ? 'opacity-40' : ''}`
        }`}
      >
        {day.number}
      </span>
    </button>
  );
};

/** Aujourd'hui : le grand bouton de la ligne, celui qu'on vient toucher. */
const TodayButton: React.FC<CheckProps> = ({ name, day, done, scheduled, onToggle }) => {
  const { t } = useT('habits');
  const blocked = !scheduled && !done;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      disabled={blocked}
      onClick={() => { haptic(12); onToggle(); }}
      aria-label={t(blocked ? 'schedule.notScheduled' : 'table.dayCell', { name, date: day.label })}
      className={`flex size-16 shrink-0 items-center justify-center self-center rounded-[22px] font-hero text-title font-bold tabular-nums transition-colors duration-200 ${
        done
          ? 'bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]'
          : `text-[rgb(var(--color-text-primary))] ${blocked ? 'bg-[rgb(var(--color-chip-page))] opacity-50' : 'shadow-[inset_0_0_0_2px_rgb(var(--color-text-primary))]'}`
      }`}
    >
      {done ? <Check size={32} strokeWidth={2.6} aria-hidden="true" /> : day.number}
    </button>
  );
};

const HabitRow: React.FC<{ habit: Habit; days: Day[] }> = ({ habit, days }) => {
  const { t, tp } = useT('habits');
  const toggle = useToggleHabitCompletion();
  const remove = useDeleteHabit();
  // « Annuler » rend l'habitude sous SON identifiant, avec son historique (R-08).
  const restore = useRestoreHabit();
  const { isPaused } = useHabitPauses();
  const [editOpen, setEditOpen] = useState(false);
  const streak = habitStreak(habit);
  const check = (day: Day): CheckProps => ({
    name: habit.name,
    day,
    done: !!habit.completions[day.key],
    scheduled: isHabitScheduledOn(habit, day.key),
    onToggle: () => toggle.mutate({ id: habit.id, date: day.key }),
  });

  const handleDelete = () => {
    remove.mutate(habit.id, {
      onSuccess: () => showUndoToast(t('card.deleted'), () => restore.mutate(habit)),
    });
  };

  return (
    <li className="flex gap-3 border-t border-[rgb(var(--color-border-muted))] py-1.5 first:border-t-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center">
          <button type="button" onClick={() => setEditOpen(true)} className="flex min-h-touch w-full min-w-0 flex-1 flex-col justify-center text-left">
            <span className="block w-full truncate text-body font-medium text-[rgb(var(--color-text-primary))]">{habit.name}</span>
            <span className="block text-label text-[rgb(var(--color-text-muted))]">
              {isPaused(habit.id) ? t('card.paused')
                : streak > 0 ? tp('board.streak', streak) : formatDurationMinutes(habit.estimatedTime)}
            </span>
          </button>
          <span className="shrink-0">
            <HabitActionsMenu habit={habit} withEditDelete onEdit={() => setEditOpen(true)} onDelete={handleDelete} />
          </span>
        </div>
        <div className="-mx-[2.5px] grid grid-cols-6">
          {days.slice(0, -1).map((day) => <PastDay key={day.key} {...check(day)} />)}
        </div>
      </div>
      <TodayButton {...check(days[days.length - 1])} />
      <HabitModal isOpen={editOpen} onClose={() => setEditOpen(false)} habit={habit} />
    </li>
  );
};

/** Prévues ce jour-là, ou faites hors planning : ce que compte une journée. */
const plannedOn = (habits: Habit[], key: string) =>
  habits.filter((habit) => habit.completions[key] || isHabitScheduledOn(habit, key));
const doneOn = (habits: Habit[], key: string) => habits.filter((habit) => habit.completions[key]).length;

/** La page Habitudes sur téléphone (maquette 395) : le compte du jour, la semaine en barres, puis une ligne par habitude. */
const MobileHabitBoard: React.FC<{ habits: Habit[] }> = ({ habits }) => {
  const { t } = useT('habits');
  const days = lastSevenDays();
  const today = days[days.length - 1].key;
  const planned = plannedOn(habits, today).length;
  const done = doneOn(habits, today);

  return (
    <>
      <div className="m-on-tone flex items-end gap-4 pb-6 pt-4">
        <p className="min-w-0 flex-1">
          <span className="m-figure block tabular-nums">{done}</span>{' '}
          <span className="mt-4 block text-body font-medium">
            {t(planned > 0 && done === planned ? 'board.allDone' : 'board.ofToday', { total: planned })}
          </span>
        </p>
        {/* Redondant avec les cases de chaque ligne : un dessin, pas une donnée de plus. */}
        <div aria-hidden="true" className="flex w-1/2 shrink-0 gap-1.5 text-center text-caption font-medium">
          {days.map((day) => {
            const total = plannedOn(habits, day.key).length;
            const share = total > 0 ? doneOn(habits, day.key) / total : 0;
            return (
              <span key={day.key} className={`flex-1 ${day.key === today ? 'font-bold' : ''}`}>
                <span className="mb-1.5 flex h-28 items-end overflow-hidden rounded-[9px] bg-[rgb(var(--color-text-primary)/0.13)]">
                  <span className="w-full rounded-[9px] bg-[rgb(var(--color-text-primary))] transition-[height] duration-500" style={{ height: `${share * 100}%` }} />
                </span>
                {day.letter}
              </span>
            );
          })}
        </div>
      </div>
      {/* Cible du tutoriel : le conteneur de la page n'a pas de boîte sur téléphone. */}
      <ul className="m-sheet" data-tutorial-id="habits-list">
        {habits.map((habit) => <HabitRow key={habit.id} habit={habit} days={days} />)}
      </ul>
    </>
  );
};

export default MobileHabitBoard;
