// Dérivations pures de `OrganizationPage` : adresse → redirection, section
// demandée → section servie, sections visibles. Sorties de
// la page pour être testées seules (ARCHITECTURE § 3).
import { sectionOpenWhileOverQuota } from '@/modules/billing/org-billing.logic';
import type { OrgSection, OrgSectionDef } from './org-sections';
import { isOrgSectionSegment, orgSectionPath, readTeamIdSegment } from './deep-link.helpers';

export type OrgRoute =
  | { redirect: string; teamId?: undefined }
  | { redirect: null; teamId: string | null };

/**
 * Segments de chemin de l'espace entreprise → redirection éventuelle, sinon
 * l'équipe ouverte : un segment inconnu vers l'aperçu, puis un second segment
 * hors `teams` ou sans forme d'id vers la section elle-même. Ne lit jamais la
 * query string : l'ancienne adresse `?tab=` est redirigée par la page, à
 * travers `safeRedirectPath` (no-open-redirect.test.ts).
 */
export function resolveOrgRoute(section: string | undefined, entityId: string | undefined): OrgRoute {
  if (section !== undefined && !isOrgSectionSegment(section)) return { redirect: '/entreprise' };
  const teamId = section === 'teams' ? readTeamIdSegment(entityId) : null;
  if (entityId !== undefined && !teamId) return { redirect: orgSectionPath(section) };
  return { redirect: null, teamId };
}

/**
 * Section servie pour la section demandée. Sans droit sur `billing`, `stats`
 * ou `reports`, retombée sur l'aperçu ; l'organigramme est masqué pour tous
 * (mig. 229).
 */
export function resolveOrgTab(
  urlTab: OrgSection,
  access: { isOwner: boolean; canStats: boolean; canReports: boolean },
): OrgSection {
  const refused = (urlTab === 'billing' && !access.isOwner)
    || urlTab === 'pyramid'
    || (urlTab === 'stats' && !access.canStats)
    || (urlTab === 'reports' && !access.canReports);
  return refused ? 'overview' : urlTab;
}

/**
 * Section fermée par un effectif au-dessus du quota ? Rapports suit la règle de
 * Paramètres, où il vivait ; l'entrée Équipes suit celle de sa vue Personnes.
 */
export function lockedByQuota(section: OrgSection, viewer: { isAdmin: boolean; isOwner: boolean }): boolean {
  return !sectionOpenWhileOverQuota(section === 'reports' ? 'settings' : section, viewer);
}

/** Entrées de navigation visibles : ni masquées, ni réservées, ni verrouillées par le quota. */
export function visibleOrgSections<T extends Pick<OrgSectionDef, 'id' | 'hidden'>>(
  sections: readonly T[],
  viewer: { canReports: boolean; isAdmin: boolean; isOwner: boolean; overQuota: boolean },
): T[] {
  return sections
    .filter((item) => !item.hidden)
    .filter((item) => item.id !== 'reports' || viewer.canReports)
    .filter((item) => !viewer.overQuota || !lockedByQuota(item.id === 'teams' ? 'members' : item.id, viewer));
}
