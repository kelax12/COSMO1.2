// ═══════════════════════════════════════════════════════════════════
// Ce que la personne peut voir et faire dans l'entreprise, et ce que
// l'abonnement impose. Lu par la page ET par la barre de gauche : une seule
// dérivation, sinon la barre proposerait une section que la page refuse.
// Chaque lecture est partagée par React Query (mêmes clés, aucune requête de plus).
// ═══════════════════════════════════════════════════════════════════
import { useOrgMembers, useMyOrgPermissions, type MyOrganization } from '@/modules/organizations';
import { useOrgTeams, useOrgTeamMembers } from '@/modules/org-teams';
import { ENTERPRISE_BILLING_ENFORCED } from '@/modules/billing/premium-config';
import { useOrgSubscription } from '@/modules/billing/org-billing.hooks';
import { isOverQuota } from '@/modules/billing/org-billing.logic';
import { useIsDemo } from '@/lib/app-mode.store';
import { canSeeStats } from './stats-scope.helpers';
import { canSeeReports, reportAccess } from './report-access.helpers';

export function useOrgAccess(org: MyOrganization, userId: string | undefined) {
  const orgId = org.id;
  const isDemo = useIsDemo();
  // `live` : c'est ici que l'on attend de voir un membre arriver.
  const { data: members = [], isPending: membersPending } = useOrgMembers(orgId, { live: true });
  const permissions = useMyOrgPermissions(orgId);
  const { data: orgSubscription, isPending: subscriptionPending } = useOrgSubscription(orgId);
  const { data: teams = [], isLoading: teamsLoading } = useOrgTeams(orgId);
  const { data: teamMembers = [] } = useOrgTeamMembers(orgId);
  const isAdmin = org.myRole === 'admin';
  const isOwner = !!userId && userId === org.ownerId;
  const subscription = orgSubscription ?? null;
  const billingLive = !isDemo && ENTERPRISE_BILLING_ENFORCED;
  // Tant que les équipes ou les droits chargent, le droit est INCONNU : la page
  // ne renvoie pas vers l'Aperçu, la barre n'affiche pas encore l'entrée.
  const reportsKnown = !teamsLoading && !permissions.isLoading;

  return {
    members,
    permissions,
    subscription,
    subscriptionPending,
    billingLive,
    isAdmin,
    isOwner,
    canStats: teamsLoading || canSeeStats(teams, { members, teamMembers, currentUserId: userId, isAdmin }),
    reportsKnown,
    canReports: !reportsKnown || canSeeReports(reportAccess(permissions.can, teams, teamMembers, userId)),
    // Effectif au-dessus du quota (baisse de palier, abonnement tombé) : l'espace
    // se verrouille. Jamais avant d'avoir lu l'abonnement ET les membres (quota
    // par défaut 5, le verrou clignoterait).
    // ⚠️ Verrou d'interface : la base sert toujours les données (pas une frontière).
    overQuota: billingLive && !membersPending && !subscriptionPending && isOverQuota(members.length, subscription),
  };
}

export type OrgAccess = ReturnType<typeof useOrgAccess>;
