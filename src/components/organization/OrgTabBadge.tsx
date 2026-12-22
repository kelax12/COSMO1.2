// Pastille de l'onglet « Entreprise » (mobile) : le MÊME nombre que « À décider ».
// Fichier à part, chargé à la demande par la barre du bas : un compte sans
// organisation ne télécharge aucun module entreprise.
import type { ReactNode } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import { useApercuDecisions } from './apercu-decisions.hooks';

interface OrgTabBadgeProps {
  orgId: string;
  render: (count: number) => ReactNode;
}

const OrgTabBadge = ({ orgId, render }: OrgTabBadgeProps) => {
  const { user } = useAuth();
  return <>{render(useApercuDecisions(orgId, user?.id).count)}</>;
};

export default OrgTabBadge;
