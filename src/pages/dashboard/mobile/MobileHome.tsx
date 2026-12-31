import React, { Suspense, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { Settings } from 'lucide-react';
import { MobileHeader, TouchTarget } from '@/components/mobile';
import { navigateWithTransition } from '@/lib/view-nav';
import { isEventPast, todayCompletionReport } from '@/components/today-moments.helpers';
import { useEventsAroundToday } from '@/modules/events';
import { useHabits } from '@/modules/habits';
import { isHabitScheduledOn } from '@/modules/habits/schedule';
import { useTasks } from '@/modules/tasks';
import { useTeamTasks } from '@/modules/team-projects';
import { useActiveOrganization } from '@/modules/organizations';
import { useAuth } from '@/modules/auth/AuthContext';
import { useTodayItems } from '@/modules/today';
import { useT } from '@/i18n/useT';
import PageErrorState from '@/components/PageErrorState';
import HomeHero from './HomeHero';
import HomeTasks from './HomeTasks';
import HomeAgenda from './HomeAgenda';
import HomeHabits from './HomeHabits';
import HomeObjectives from './HomeObjectives';

const InboxMenu = React.lazy(() => import('@/components/InboxMenu'));

/**
 * L'accueil mobile : ce qui reste à faire aujourd'hui, puis l'agenda, les
 * habitudes et les objectifs. Aucun widget ici, ils vivent sur grand écran.
 */
const MobileHome: React.FC = () => {
  const { t } = useT('common');
  const navigate = useNavigate();
  const { user } = useAuth();
  const { activeOrg } = useActiveOrganization();
  const { items, isLoading } = useTodayItems();
  const { data: tasks = [], isError, error, refetch } = useTasks();
  const { data: teamTasks = [] } = useTeamTasks(activeOrg?.id);
  const { data: events = [], isLoading: eventsLoading } = useEventsAroundToday();
  const { data: habits = [], isLoading: habitsLoading } = useHabits();
  // Les complétions sont rangées par jour LOCAL de la machine (C-03).
  const today = new Date().toLocaleDateString('en-CA');

  const todaysHabits = useMemo(
    () => habits.filter((habit) => habit.completions[today] || isHabitScheduledOn(habit, today)),
    [habits, today],
  );
  const report = useMemo(
    () => todayCompletionReport({
      tasks,
      teamTasks: user ? teamTasks.filter((task) => task.assigneeIds.includes(user.id)) : [],
      habits,
      events,
    }),
    [tasks, teamTasks, user, habits, events],
  );

  const now = new Date();
  const eventsLeft = events.filter((event) =>
    new Date(event.start).toLocaleDateString('en-CA') === today && !isEventPast(event, now)).length;

  return (
    <div className="m-page min-h-full px-gutter pb-6 pt-2">
      <MobileHeader
        compactTitle={t('nav.dashboard')}
        compactAt={150}
        actions={<>
          <Suspense fallback={<span className="inline-block size-11" aria-hidden="true" />}>
            <InboxMenu />
          </Suspense>
          <TouchTarget aria-label={t('nav.settings')} onClick={() => navigateWithTransition(navigate, '/settings', 'push')} className="-mr-2.5">
            <Settings size={21} aria-hidden="true" />
          </TouchTarget>
        </>}
      />
      {isError ? (
        <div className="m-sheet"><PageErrorState subject={t('pageError.subjectTasks')} error={error} onRetry={() => void refetch()} /></div>
      ) : (
        <>
          <HomeHero
            isLoading={isLoading}
            left={items.length}
            habitsLeft={todaysHabits.filter((habit) => !habit.completions[today]).length}
            eventsLeft={eventsLeft}
            report={report}
          />
          <div className="m-sheet space-y-2.5">
            <HomeTasks items={items} />
            <HomeAgenda events={events} isLoading={eventsLoading} />
            <HomeHabits habits={todaysHabits} today={today} isLoading={habitsLoading} />
            <HomeObjectives />
          </div>
        </>
      )}
    </div>
  );
};

export default MobileHome;
