import React, { useState } from 'react';
import { Check } from 'lucide-react';
import HabitActionsMenu from '@/components/HabitActionsMenu';
import HabitModal from '@/components/HabitModal';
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
  short: string;
  label: string;
}

/** Les sept derniers jours, aujourd'hui en dernier. Clés LOCALES, celles de `completions`. */
function lastSevenDays(): Day[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const short = formatDate(date, { weekday: 'short' });
    return { key: date.toLocaleDateString('en-CA'), short, label: `${short} ${date.getDate()}` };
  });
}

/**
 * Une journée d'une habitude. La cible fait toute la colonne sur 44 px ; les
 * jours faits qui se suivent se soudent en une seule barre : c'est la série.
 */
const DayCell: React.FC<{
  name: string;
  day: Day;
  isToday: boolean;
  done: boolean;
  scheduled: boolean;
  joinLeft: boolean;
  joinRight: boolean;
  onToggle: () => void;
}> = ({ name, day, isToday, done, scheduled, joinLeft, joinRight, onToggle }) => {
  const { t } = useT('habits');
  const blocked = !scheduled && !done;
  const look = done
    ? `bg-[rgb(var(--color-accent-solid))] ${joinLeft ? '' : 'ml-[3px] rounded-l-[10px]'} ${joinRight ? '' : 'mr-[3px] rounded-r-[10px]'}`
    : `mx-[3px] rounded-[10px] ${blocked ? 'opacity-35' : ''} ${
      isToday && scheduled
        ? 'shadow-[inset_0_0_0_2px_rgb(var(--color-accent))]'
        : 'bg-[rgb(var(--color-chip-bg))]'
    }`;
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      disabled={blocked}
      onClick={onToggle}
      aria-label={t(blocked ? 'schedule.notScheduled' : 'table.dayCell', { name, date: day.label })}
      className="flex h-11 items-center"
    >
      <span className={`flex h-[34px] flex-1 items-center justify-center transition-colors duration-200 ${look}`}>
        {done && <Check size={18} strokeWidth={3} aria-hidden="true" className="text-[rgb(var(--color-accent-solid-foreground))]" />}
      </span>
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

  const handleDelete = () => {
    remove.mutate(habit.id, {
      onSuccess: () => showUndoToast(t('card.deleted'), () => restore.mutate(habit)),
    });
  };

  return (
    <li className="border-t border-[rgb(var(--color-border-muted))] pb-3 pt-1.5">
      <div className="flex items-center">
        <button type="button" onClick={() => setEditOpen(true)} className="flex min-h-touch min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1 truncate text-body font-medium text-[rgb(var(--color-text-primary))]">{habit.name}</span>
          <span className="shrink-0 text-label text-[rgb(var(--color-text-muted))]">
            {isPaused(habit.id) ? t('card.paused')
              : streak > 0 ? tp('board.streak', streak) : formatDurationMinutes(habit.estimatedTime)}
          </span>
        </button>
        <span className="-mr-2.5 shrink-0">
          <HabitActionsMenu habit={habit} withEditDelete onEdit={() => setEditOpen(true)} onDelete={handleDelete} />
        </span>
      </div>
      <div className="-mx-[3px] grid grid-cols-7">
        {days.map((day, index) => (
          <DayCell
            key={day.key}
            name={habit.name}
            day={day}
            isToday={index === days.length - 1}
            done={!!habit.completions[day.key]}
            scheduled={isHabitScheduledOn(habit, day.key)}
            joinLeft={index > 0 && !!habit.completions[days[index - 1].key]}
            joinRight={index < days.length - 1 && !!habit.completions[days[index + 1].key]}
            onToggle={() => toggle.mutate({ id: habit.id, date: day.key })}
          />
        ))}
      </div>
      <HabitModal isOpen={editOpen} onClose={() => setEditOpen(false)} habit={habit} />
    </li>
  );
};

/** La page Habitudes sur téléphone : où en est la journée, puis sept jours par habitude. */
const MobileHabitBoard: React.FC<{ habits: Habit[] }> = ({ habits }) => {
  const { t } = useT('habits');
  const days = lastSevenDays();
  const today = days[days.length - 1].key;
  const planned = habits.filter((habit) => habit.completions[today] || isHabitScheduledOn(habit, today));
  const done = planned.filter((habit) => habit.completions[today]).length;

  return (
    <>
      <p className="mb-6 mt-3 flex items-baseline gap-2 text-[rgb(var(--color-text-primary))]">
        <span className="text-hero font-bold tabular-nums">{done}</span>
        <span className="text-headline font-medium">
          {t(planned.length > 0 && done === planned.length ? 'board.allDone' : 'board.ofToday', { total: planned.length })}
        </span>
      </p>
      <div aria-hidden="true" className="-mx-[3px] mb-2 grid grid-cols-7 text-center text-label font-medium text-[rgb(var(--color-text-muted))]">
        {days.map((day, index) => (index === days.length - 1
          ? <span key={day.key} className="font-bold text-[rgb(var(--color-text-primary))]">{t('board.today')}</span>
          : <span key={day.key}>{day.short}</span>))}
      </div>
      <ul>
        {habits.map((habit) => <HabitRow key={habit.id} habit={habit} days={days} />)}
      </ul>
    </>
  );
};

export default MobileHabitBoard;
