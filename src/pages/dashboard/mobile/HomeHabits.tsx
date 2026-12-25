import React from 'react';
import { useNavigate } from 'react-router';
import { CheckCheck } from 'lucide-react';
import { CheckDot, SectionLink, SectionTitle } from '@/components/mobile';
import { useToggleHabitCompletion, type Habit } from '@/modules/habits';
import { formatDurationMinutes } from '@/lib/duration';
import { useT } from '@/i18n/useT';
import { EmptyLine, HomeCard, MoreRow, ROW_LINE, RowsSkeleton } from './home-parts';

interface Props {
  /** Habitudes prévues aujourd'hui, ou faites aujourd'hui hors planning. */
  habits: Habit[];
  /** Clé de jour LOCALE (`YYYY-MM-DD`), celle de `completions`. */
  today: string;
  isLoading: boolean;
}

const HomeHabits: React.FC<Props> = ({ habits, today, isLoading }) => {
  const { t, tp } = useT('dashboard');
  const { t: tCommon } = useT('common');
  const navigate = useNavigate();
  const toggle = useToggleHabitCompletion();
  const pending = habits.filter((habit) => !habit.completions[today]);
  const done = habits.length - pending.length;

  return (
    <section>
      <SectionTitle
        title={tCommon('nav.habits')}
        action={<SectionLink onClick={() => navigate('/habits')}>{t('home.seeAll')}</SectionLink>}
      />
      <HomeCard>
        {isLoading && habits.length === 0 && <RowsSkeleton />}
        {!isLoading && habits.length === 0 && (
          <>
            <EmptyLine>{t('habits.empty')}</EmptyLine>
            <button
              type="button"
              onClick={() => navigate('/habits', { state: { openCreate: true } })}
              className={`min-h-touch w-full text-left text-body font-medium text-[rgb(var(--color-accent))] ${ROW_LINE}`}
            >
              {t('habits.create')}
            </button>
          </>
        )}
        <ul>
          {pending.map((habit, index) => (
            <li key={habit.id} className="flex items-center">
              <button
                type="button"
                onClick={() => toggle.mutate({ id: habit.id, date: today })}
                aria-label={t('today.markDone', { name: habit.name })}
                aria-pressed={false}
                className="-ml-2.5 mr-1 flex size-11 shrink-0 items-center justify-center"
              >
                <CheckDot checked={false} />
              </button>
              <button
                type="button"
                onClick={() => navigate('/habits')}
                className={`flex min-h-[62px] w-full min-w-0 flex-1 flex-col justify-center py-2 pr-4 text-left ${index > 0 ? ROW_LINE : ''}`}
              >
                <span className="block w-full truncate text-body font-medium text-[rgb(var(--color-text-primary))]">{habit.name}</span>
                <span className="mt-0.5 block text-label text-[rgb(var(--color-text-muted))]">{formatDurationMinutes(habit.estimatedTime)}</span>
              </button>
            </li>
          ))}
        </ul>
        {done > 0 && (
          <MoreRow label={tp('home.habitsDone', done)} icon={<CheckCheck size={22} />} onClick={() => navigate('/habits')} />
        )}
      </HomeCard>
    </section>
  );
};

export default HomeHabits;
