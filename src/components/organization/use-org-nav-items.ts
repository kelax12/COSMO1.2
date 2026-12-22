import { useT } from '@/i18n/useT';
import { orgSectionPath } from './deep-link.helpers';
import { visibleOrgSections } from './org-page.helpers';
import { ORG_SECTIONS, type OrgNavItem } from './org-sections';
import type { OrgAccess } from './use-org-access';

/** Entrées de navigation, les mêmes dans la barre de gauche et la feuille mobile. */
export function useOrgNavItems(access: OrgAccess): OrgNavItem[] {
  const { t } = useT('org');
  const { isAdmin, isOwner, overQuota } = access;
  const canReports = access.reportsKnown && access.canReports;
  return visibleOrgSections(ORG_SECTIONS, { isAdmin, isOwner, overQuota, canReports }).map(({ id, labelKey, Icon }) => ({
    id,
    label: t(labelKey),
    Icon,
    // Espace en pause : des deux vues d'« Équipes », seule Personnes reste
    // ouverte (retirer des membres pour en sortir).
    href: orgSectionPath(id === 'teams' && overQuota ? 'members' : id),
  }));
}
