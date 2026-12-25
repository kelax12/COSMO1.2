import React from 'react';
import { BarChart3, CalendarDays, CheckSquare } from 'lucide-react';
import { HabitIcon, OkrIcon } from '@/components/icons/cosmo-icons';
import { useT } from '@/i18n/useT';
import { MobileAgendaByCategory } from './MobileStatistics';
import StatSectionHeading from './StatSectionHeading';
import { HabitHeatmap } from './lazy-surfaces';
import { AgendaStatistics, HabitsStatistics, OKRStatistics, OverviewStatistics, TasksStatistics } from './sections';

type Props =
  & { isMobile: boolean; periodText: string }
  & React.ComponentProps<typeof OverviewStatistics>
  & React.ComponentProps<typeof TasksStatistics>
  & React.ComponentProps<typeof AgendaStatistics>
  & React.ComponentProps<typeof OKRStatistics>
  & React.ComponentProps<typeof HabitsStatistics>;

/**
 * Les cinq familles de la page Statistiques, à la suite : chaque en-tête porte
 * l'icône et la couleur de sa famille, la vue globale y ajoute la période.
 * ❌ Pas de sélecteur de section : elles tiennent à la suite.
 */
const StatisticsFamilies: React.FC<Props> = ({
  isMobile, periodText, workTimeData, tasks, events, objectives, krCompletions, habits,
  rollingRange, selectedPeriod, now, colorSettings, categories,
}) => {
  const { t } = useT('statistics');
  return (
    <>
      {isMobile ? (
        // Sur téléphone, la répartition est déjà dans `MobileOverview`.
        <MobileAgendaByCategory events={events} categories={categories} />
      ) : (
        <>
          <StatSectionHeading section={{ label: t('sections.all'), icon: BarChart3, color: '#8B5CF6' }} suffix={periodText} />
          <OverviewStatistics workTimeData={workTimeData} />
        </>
      )}

      <StatSectionHeading section={{ label: t('sections.tasks'), icon: CheckSquare, color: '#3B82F6' }} />
      <TasksStatistics tasks={tasks} colorSettings={colorSettings} categories={categories} />

      {!isMobile && (
        <>
          <StatSectionHeading section={{ label: t('sections.agenda'), icon: CalendarDays, color: '#ef4444' }} />
          <AgendaStatistics events={events} categories={categories} />
        </>
      )}

      <StatSectionHeading section={{ label: t('sections.okr'), icon: OkrIcon, color: '#22C55E' }} />
      <OKRStatistics objectives={objectives} krCompletions={krCompletions} rollingRange={rollingRange} />

      <StatSectionHeading section={{ label: t('sections.habits'), icon: HabitIcon, color: '#EAB308' }} />
      <HabitsStatistics habits={habits} rollingRange={rollingRange} selectedPeriod={selectedPeriod} now={now} />
      <div className="mt-6">
        <HabitHeatmap habits={habits} now={now} />
      </div>
    </>
  );
};

export default StatisticsFamilies;
