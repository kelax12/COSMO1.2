import React from 'react';
import { SectionDivider } from '@/components/mobile';
import TodayHabits from '@/components/TodayHabits';
import TodayMoments from '@/components/TodayMoments';
import ActiveOKRs from '@/components/ActiveOKRs';
import RecentShortcuts from './RecentShortcuts';

/**
 * Le fil de l'accueil MOBILE (maquette 28) : raccourcis récents (point 8 du
 * design mobile, grille Spotify), puis le fil découpé en trois moments,
 * rendez-vous et tâches mélangés, puis Habitudes et OKR sans carte. Le mobile
 * n'a pas de widgets.
 */
const MobileDashboardFeed: React.FC = () => (
  <>
    <RecentShortcuts />
    <TodayMoments />
    <SectionDivider />
    <TodayHabits />
    <SectionDivider />
    <ActiveOKRs />
  </>
);

export default MobileDashboardFeed;
