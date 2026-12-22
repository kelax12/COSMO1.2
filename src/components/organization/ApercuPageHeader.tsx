// En-tête de l'Aperçu : le titre EST le nombre de décisions qui m'attendent,
// le même que la barre latérale et la liste dessous (`useApercuDecisions`).
import type { ReactNode } from 'react';
import { useAuth } from '@/modules/auth/AuthContext';
import type { MyOrganization } from '@/modules/organizations';
import OrgPageHeader from './OrgPageHeader';
import { useApercuDecisions } from './apercu-decisions.hooks';
import { useDecisionsHeadline } from './apercu-headline';

const ApercuPageHeader = ({ org, actions }: { org: MyOrganization; actions: ReactNode }) => {
  const { user } = useAuth();
  const { count, isLoading } = useApercuDecisions(org.id, user?.id);
  const { headline, today } = useDecisionsHeadline(count, isLoading);
  return <OrgPageHeader title={headline} subtitle={today} orgName={org.name} actions={actions} />;
};

export default ApercuPageHeader;
