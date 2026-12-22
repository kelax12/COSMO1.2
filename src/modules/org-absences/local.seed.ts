// ORG-ABSENCES : jeu de démonstration, sans texte donc sans traduction. Dates
// relatives : une absence à venir (Jean) et une demande de relais (Camille).
import { DEMO_ORG_ID } from '@/modules/team-projects/local.seed';
import { addDaysToKey, todayKeyInTz } from '@/lib/timezone';
import type { OrgAbsence } from './types';

export const seedAbsences = (): OrgAbsence[] => {
  const day = (n: number) => addDaysToKey(todayKeyInTz(), n);
  return [
    {
      id: 'absence-demo-1', orgId: DEMO_ORG_ID, userId: 'user-camille',
      startDay: day(3), endDay: day(10), coverRequestedAt: new Date().toISOString(),
    },
    {
      id: 'absence-demo-2', orgId: DEMO_ORG_ID, userId: 'friend-2',
      startDay: day(6), endDay: day(9), coverRequestedAt: null,
    },
  ];
};
