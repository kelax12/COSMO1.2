import React from 'react';
import { SectionDivider } from '@/components/mobile';
import TodayHabits from '@/components/TodayHabits';
import TodayMoments from '@/components/TodayMoments';
import ActiveOKRs from '@/components/ActiveOKRs';

/**
 * Le fil de l'accueil MOBILE (maquette 28) : le fil découpé en trois moments,
 * rendez-vous et tâches mélangés, puis Habitudes et OKR sans carte. Le mobile
 * n'a pas de widgets.
 */
const MobileDashboardFeed: React.FC = () => (
  <>
    <TodayMoments />
    <SectionDivider />
    <TodayHabits />
    <SectionDivider />
    <ActiveOKRs />
  </>
);

export default MobileDashboardFeed;
