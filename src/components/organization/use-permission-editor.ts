// ═══════════════════════════════════════════════════════════════════
// Fiche de permissions ouverte depuis l'annuaire
//
// L'enregistrement réécrit TOUTE la ligne du membre : tant que les réglages
// n'ont pas été lus, la fiche ne s'ouvre pas, sinon elle les effacerait.
// ═══════════════════════════════════════════════════════════════════

import { useState } from 'react';
import { useOrgMemberPermissions, useSetMemberPermissions, type OrgMember } from '@/modules/organizations';
import { toast } from '@/lib/toast';
import { useT } from '@/i18n/useT';

export const usePermissionEditor = (orgId: string) => {
  const { t } = useT('orgAdmin');
  const { data: orgPermissions, isLoadingError, refetch } = useOrgMemberPermissions(orgId);
  const setPermissions = useSetMemberPermissions();
  const [target, setTarget] = useState<OrgMember | null>(null);

  const openPermissions = (member: OrgMember) => {
    if (!isLoadingError) return setTarget(member);
    toast.error(t('loadErrors.permissions'));
    void refetch();
  };
  return {
    orgPermissions,
    setPermissions,
    /** `null` aussi tant que les réglages ne sont pas lus. */
    editingPerms: orgPermissions ? target : null,
    openPermissions,
    closePermissions: () => setTarget(null),
  };
};
