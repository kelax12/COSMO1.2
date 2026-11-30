import React from 'react';
import TodayHabits from '@/components/TodayHabits';
import TodayMoments from '@/components/TodayMoments';
import ActiveOKRs from '@/components/ActiveOKRs';

/**
 * Le fil de l'accueil MOBILE (maquette 28) : le fil découpé en trois moments,
 * rendez-vous et tâches mélangés, puis Habitudes et OKR. Chaque section est
 * une carte sur le fond de page (fonds en trois paliers, index.css) : plus
 * besoin de SectionDivider entre elles. Le mobile n'a pas de widgets.
 */
const MobileDashboardFeed: React.FC = () => (
  <>
    <TodayMoments />
    <TodayHabits />
    <ActiveOKRs />
  </>
);

export default MobileDashboardFeed;
