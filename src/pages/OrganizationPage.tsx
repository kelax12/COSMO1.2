import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { markOrgSeen } from '@/lib/hooks/use-org-notifications';
import { useRecordRecentProject } from '@/components/organization/org-page.hooks';
import { useAuth, type User } from '@/modules/auth/AuthContext';
import { useActiveOrganization, useOrgRoles, type MyOrganization, type OrgMember } from '@/modules/organizations';
import { isQuotaReached, effectiveQuota, needsPaymentAttention, membersOverQuota } from '@/modules/billing/org-billing.logic';
import OrgPageHeader from '@/components/organization/OrgPageHeader';
import ApercuPageHeader from '@/components/organization/ApercuPageHeader';
import { MobileHeader } from '@/components/mobile';
import OrgNotificationsBell from '@/components/organization/OrgNotificationsBell';
import { OrgGuideLauncher } from '@/components/org-guide/OrgGuideLauncher';
import type { GuideViewer } from '@/components/org-guide/guide-types';
import OrgSectionNav from '@/components/organization/OrgSectionNav';
import { ORG_HEADER_SLOT } from '@/components/organization/OrgHeaderAction';
import OrgTeamsViews from '@/components/organization/OrgTeamsViews';
import { ORG_SECTIONS, type OrgSection } from '@/components/organization/org-sections';
import { isOrgSectionSegment, legacyOrgTabRedirect, orgSectionPath } from '@/components/organization/deep-link.helpers';
import { safeRedirectPath } from '@/lib/safe-redirect';
import { lockedByQuota, resolveOrgRoute, resolveOrgTab } from '@/components/organization/org-page.helpers';
import { useOrgAccess, type OrgAccess } from '@/components/organization/use-org-access';
import { WEEKLY_REVIEW_ENABLED } from '@/components/organization/weekly-review.links';
import MyWorkTab from '@/components/organization/MyWorkTab';
import { MyWorkSkeleton, TeamTasksSkeleton, TeamOverviewSkeleton, OrgTabSkeleton } from '@/components/organization/OrgLoadingSkeletons';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useT } from '@/i18n/useT';
import { useIsDemo } from '@/lib/app-mode.store';
import OrgWelcomeGate from '@/components/onboarding/enterprise/OrgWelcomeGate';
import type { KeyOf } from '@/i18n/catalog';

// ── Onglets chargés à la demande : un chunk par onglet. `MyWorkTab` reste EAGER (onglet par défaut, ses blocs sont préchargés : `MyWorkSections`).
// Second argument de `lazyWithRetry` VIDE : les catalogues sont déclarés par la ROUTE (`App.tsx`). Un onglet qui DÉCLARE sa liste devient une frontière contrôlée par `lazy-namespaces.guard.test.ts` (`TAB_GATE_HOSTS`, `scripts/i18n-shell-namespaces.mjs`) et doit couvrir TOUT son sous-arbre, `org` compris. `portfolio` n'est payé que par Projets.
const TeamProjectsTab = lazyWithRetry(() => import('@/components/organization/TeamProjectsTab'), ['org', 'orgAdmin', 'overlays', 'portfolio', 'tasks']);
const TeamTasksTab = lazyWithRetry(() => import('@/components/organization/TeamTasksTab'), ['csv', 'eventModal', 'org', 'orgAdmin', 'overlays', 'portfolio', 'tasks']);
const TeamOKRTab = lazyWithRetry(() => import('@/components/organization/TeamOKRTab'), ['okr', 'org', 'orgAdmin', 'overlays', 'portfolio']);
const TeamOverviewTab = lazyWithRetry(() => import('@/components/organization/TeamOverviewTab'));
const OrgBillingTab = lazyWithRetry(() => import('@/components/organization/OrgBillingTab'), ['org', 'orgAccount', 'orgAdmin', 'overlays']);
const OrgPastDueBanner = lazyWithRetry(() => import('@/components/organization/OrgPastDueBanner'));
const OrgOverQuotaLock = lazyWithRetry(() => import('@/components/organization/OrgOverQuotaLock'));
// Personnes, Équipes (et la page de chaque équipe), Rapports et Paramètres ont chacun leur
// adresse et leur chunk : seul qui ouvre `/entreprise/members` paie la section.
const OrgMembersSection = lazyWithRetry(() => import('@/components/organization/OrgMembersSection'));
const TeamsSection = lazyWithRetry(() => import('@/components/organization/TeamsSection'));
const TeamPage = lazyWithRetry(() => import('@/components/organization/TeamPage'));
// Rapports d'activité (mig. 202) : un chunk à part, payé par qui l'ouvre.
const OrgReportsSection = lazyWithRetry(() => import('@/components/organization/OrgReportsSection'));
const WeeklyReviewPage = lazyWithRetry(() => import('@/components/organization/WeeklyReviewPage'), ['org', 'orgAdmin', 'overlays', 'tasks']);
// Menu « Créer » : le menu déroulant pèse, il n'entre pas dans ce chunk (plafonné).
const OrgCreateMenu = lazyWithRetry(() => import('@/components/organization/OrgCreateMenu'));
const OrgSettingsSection = lazyWithRetry(() => import('@/components/organization/OrgSettingsSection'), ['csv', 'okr', 'org', 'orgAccount', 'orgAdmin', 'overlays', 'portfolio', 'settings', 'tasks']);

// Feuilles et dialogues : conditionnels au rendu ET au téléchargement. Glossaire et liens profonds (`?task=`) : UNE entrée paresseuse (`OrgPageOverlays`).
const OrgPageOverlays = lazyWithRetry(() => import('@/components/organization/OrgPageOverlays'), ['eventModal', 'org', 'orgAccount', 'orgAdmin', 'overlays', 'tasks']);

type OrgTab = OrgSection;

/**
 * Espace entreprise. Chaque section est une ROUTE (`/entreprise/projects`) ; barre de gauche (`OrgSidebar`, rendue par `Layout`) sur desktop, onglets (`OrgSectionNav`) sur mobile. Réservé aux membres : un non-membre est redirigé vers le dashboard.
 */
/** Squelette d'un onglet dont le chunk est en vol : le même que celui du chargement de DONNÉES des trois onglets qui en ont un. */
const tabFallback = (tab: OrgTab, tOrgAdmin: (key: KeyOf<'orgAdmin'>) => string) => {
  if (tab === 'overview') return <MyWorkSkeleton label={tOrgAdmin('myWork.loading')} />;
  if (tab === 'tasks') return <TeamTasksSkeleton label={tOrgAdmin('page.tasksTabLoading')} />;
  if (tab === 'stats') return <TeamOverviewSkeleton label={tOrgAdmin('overview.loading')} />;
  return <OrgTabSkeleton label={tOrgAdmin('page.tabLoading')} />;
};

/** Ouvre la palette Ctrl+K (écoutée dans `CommandPalette.tsx`). */
const openSearch = () => window.dispatchEvent(new CustomEvent('open-command-palette'));

/**
 * `?guide=1` (fin de la constellation) : ouvre le guide une seule fois, puis
 * le paramètre quitte l'URL pour qu'un rechargement ne le rouvre pas.
 */
function useGuideOpenSignal(searchParams: URLSearchParams, setSearchParams: ReturnType<typeof useSearchParams>[1]) {
  const [openGuide] = useState(() => searchParams.get('guide') === '1');
  useEffect(() => {
    if (searchParams.get('guide') !== '1') return;
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('guide');
      return next;
    }, { replace: true });
  }, [searchParams, setSearchParams]);
  return openGuide;
}

/** Le nom de la section ouverte. Personnes et Équipes gardent chacune le leur. */
const sectionTitle = (tab: OrgTab, t: (key: KeyOf<'org'>) => string) => (tab === 'billing'
  ? t('settingsCard.billing')
  : t(ORG_SECTIONS.find((s) => s.id === tab)?.labelKey ?? 'tabs.overview'));

/** En-tête desktop : la section ouverte en titre, la cloche, « Créer » sur l'Aperçu. */
function OrgDesktopHeader({ org, tab, actions }: { org: MyOrganization; tab: OrgTab; actions: ReactNode }) {
  const { t } = useT('org');
  if (tab === 'overview') return <ApercuPageHeader org={org} actions={actions} />;
  return <OrgPageHeader title={sectionTitle(tab, t)} orgName={org.name} actions={actions} />;
}

/** Bannières d'abonnement, au-dessus du contenu. */
// Téléphone : une section vit dans la feuille. L'Aperçu pose la sienne lui-même, une fois chargé.
const SHEET = 'm-sheet md:contents';
const contentClass = (tab: OrgTab, locked: boolean) => (tab === 'overview' && !locked ? 'contents' : SHEET);
const fallbackClass = (tab: OrgTab) => (tab === 'overview' ? SHEET : 'contents');

function OrgSubscriptionBanners({ orgId, memberCount, showPastDue, showSeatsFull }: {
  orgId: string;
  memberCount: number;
  showPastDue: boolean;
  showSeatsFull: boolean;
}) {
  const { t: tOrgAdmin, tp: tpOrgAdmin } = useT('orgAdmin');
  return (
    <>
      {/* Impayé : propriétaire seul, au-dessus de tout.
          Chunk chargé seulement quand l'abonnement est `past_due`. */}
      {showPastDue && (
        <Suspense fallback={null}>
          <OrgPastDueBanner orgId={orgId} memberCount={memberCount} />
        </Suspense>
      )}

      {/* Bannière sièges : affichée UNIQUEMENT quand il faut changer de plan
          (facturation active ET quota atteint). Le simple constat « gratuit
          jusqu'à 5, rien ne change » n'appelait aucune action : retiré. */}
      {showSeatsFull && (
        <div className="mb-5 rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-hover))] px-4 py-3">
          <p className="text-xs text-[rgb(var(--color-text-secondary))]">
            <span className="font-semibold text-[rgb(var(--color-text-primary))]">{tpOrgAdmin('page.memberCountDot', memberCount)}</span>{' '}
            {tOrgAdmin('page.freemiumOver')}
          </p>
        </div>
      )}
    </>
  );
}

/** Ce que la page sait du visiteur et de l'abonnement, transmis aux sections. */
interface OrgSectionContext {
  tab: OrgTab;
  overQuota: boolean;
  sectionLocked: boolean;
  org: MyOrganization;
  members: OrgMember[];
  currentUserId: string | undefined;
  isOwner: boolean;
  isAdmin: boolean;
  canInvite: boolean;
  canEditDependencies: boolean;
  canCreateTeam: boolean;
  canStats: boolean;
  /** Droits sur les rapports connus (jamais pendant le chargement). */
  reportsKnown: boolean;
  /** Facturation active hors démo : le quota et le changement de forfait s'appliquent. */
  billingLive: boolean;
  subscriptionPending: boolean;
  seatsFull: boolean;
  seatsQuota: number | null;
  pastDue: boolean;
  teamId: string | null;
}

/** Le contenu de la section servie (les onglets sont exclusifs). */
function OrgSectionContent({ tab, ctx, setTab }: { tab: OrgTab; ctx: OrgSectionContext; setTab: (id: OrgTab) => void }) {
  const { t: tOrgAdmin } = useT('orgAdmin');
  const { org: myOrg, members, currentUserId, isOwner, isAdmin, canInvite, canEditDependencies, seatsFull, seatsQuota } = ctx;
  switch (tab) {
    case 'overview':
      return <MyWorkTab orgId={myOrg.id} members={members} currentUserId={currentUserId} canEditDependencies={canEditDependencies} />;
    case 'stats':
      return ctx.canStats ? <TeamOverviewTab orgId={myOrg.id} members={members} isAdmin={isAdmin} currentUserId={currentUserId} /> : null;
    case 'review':
      if (!WEEKLY_REVIEW_ENABLED) return <Navigate to={orgSectionPath('overview')} replace />;
      return <WeeklyReviewPage orgId={myOrg.id} members={members} currentUserId={currentUserId} />;
    case 'tasks':
      return <TeamTasksTab orgId={myOrg.id} members={members} currentUserId={currentUserId} canEditDependencies={canEditDependencies} isAdmin={isAdmin} />;
    case 'projects':
      return <TeamProjectsTab orgId={myOrg.id} members={members} currentUserId={currentUserId} canEditDependencies={canEditDependencies} isAdmin={isAdmin} />;
    case 'okr':
      return <TeamOKRTab orgId={myOrg.id} />;
    case 'billing':
      return (
        <OrgBillingTab
          orgId={myOrg.id}
          isOwner={isOwner}
          onBack={() => setTab('overview')}
        />
      );
    case 'members':
      return (
        <OrgMembersSection
          org={myOrg}
          members={members}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          canInvite={canInvite}
          seatsFull={seatsFull}
          seatsQuota={ctx.billingLive && !ctx.subscriptionPending ? seatsQuota : undefined}
          onChangePlan={isOwner && ctx.billingLive ? () => setTab('billing') : undefined}
        />
      );
    case 'teams':
      return ctx.teamId ? (
        <TeamPage orgId={myOrg.id} teamId={ctx.teamId} members={members} currentUserId={currentUserId} isAdmin={isAdmin} />
      ) : (
        <TeamsSection
          orgId={myOrg.id}
          members={members}
          currentUserId={currentUserId}
          isAdmin={isAdmin}
          canCreateTeam={ctx.canCreateTeam}
        />
      );
    case 'reports':
      return ctx.reportsKnown
        ? <OrgReportsSection orgId={myOrg.id} members={members} currentUserId={currentUserId} />
        : <OrgTabSkeleton label={tOrgAdmin('page.tabLoading')} />;
    case 'settings':
      return (
        <OrgSettingsSection
          org={myOrg}
          members={members}
          currentUserId={currentUserId}
          isOwner={isOwner}
          isAdmin={isAdmin}
          canInvite={canInvite}
          seatsFull={seatsFull}
          seatsQuota={seatsQuota}
          pastDue={ctx.pastDue}
        />
      );
    default:
      return null;
  }
}

/**
 * La section servie, le verrou de quota et le contexte passé aux sections,
 * tirés de `useOrgAccess` (partagé avec la barre de gauche).
 */
function useOrgWorkspace(o: {
  org: MyOrganization;
  access: OrgAccess;
  userId: string | undefined;
  urlTab: OrgTab;
  teamId: string | null;
}) {
  const { org: myOrg, access, urlTab, teamId } = o;
  const orgId = myOrg.id;
  const { members, permissions, subscription, isAdmin, isOwner, canStats, canReports, overQuota, billingLive } = access;
  // Badge nav (reco #7) : « vu » est marqué en QUITTANT la page ; au montage, `lastSeen` repasserait à `now` et les badges naîtraient à zéro.
  useEffect(() => {
    if (!orgId) return;
    return () => markOrgSeen(orgId);
  }, [orgId]);
  const tab = resolveOrgTab(urlTab, { isOwner, canStats, canReports });

  return {
    tab,
    overQuota,
    sectionLocked: overQuota && lockedByQuota(tab, { isAdmin, isOwner }),
    org: myOrg,
    members,
    currentUserId: o.userId,
    isOwner,
    isAdmin,
    // Un seul grade, administrateur ; tout le reste passe par les rôles
    // personnalisés et la fiche (mig. 229). Encadrer quelqu'un n'ouvre plus rien.
    canInvite: permissions.can['member.invite'],
    // Le graphe de dépendances d'une tâche suit le droit de modifier les tâches.
    canEditDependencies: permissions.can['task.editAny'],
    canCreateTeam: permissions.can['team.create'],
    canStats,
    reportsKnown: access.reportsKnown,
    billingLive,
    subscriptionPending: access.subscriptionPending,
    // Quota de sièges bloquant : le gate serveur (`org_seats_allowed`, mig. 067) ne refuse que si le drapeau `enterprise_seat_limit` est actif ; le client annonce d'avance ce que le serveur appliquera.
    // ⚠️ Le seuil est celui de l'ABONNEMENT, jamais `ORG_FREE_SEATS` en dur (palier « Département » = 20 sièges). `isQuotaReached` porte la règle de `org_seats_allowed()`. Démo : pas de facturation réelle.
    seatsFull: billingLive && isQuotaReached(members.length, subscription),
    seatsQuota: effectiveQuota(subscription),
    pastDue: needsPaymentAttention(subscription),
    teamId,
  };
}

/** Ce que la page a résolu (adresse, arrivée) avant ses early returns, transmis à l'espace. */
interface OrgWorkspaceProps {
  org: MyOrganization;
  user: User | null;
  urlTab: OrgTab;
  teamId: string | null;
  setTab: (id: OrgTab) => void;
  isDemo: boolean;
  /** Décidés à l'arrivée sur la page, une fois. */
  arrivedBare: boolean;
  openGuide: boolean;
  hasEntityParam: boolean;
}

/** L'espace d'un membre : en-têtes, bannières, section servie, navigation, accueil, fiches. */
function OrgWorkspace({ org: myOrg, user, urlTab, teamId, setTab, isDemo, arrivedBare, openGuide, hasEntityParam }: OrgWorkspaceProps) {
  const { t } = useT('org');
  const { t: tOrgAdmin, tp: tpOrgAdmin } = useT('orgAdmin');
  const userId = user?.id;
  const access = useOrgAccess(myOrg, userId);
  const { isError: rolesUnavailable } = useOrgRoles(myOrg.id);
  useRecordRecentProject(myOrg.id, userId, urlTab);
  const w = useOrgWorkspace({ org: myOrg, access, userId, urlTab, teamId });
  const { members, isAdmin, isOwner, tab, overQuota, sectionLocked, seatsFull, seatsQuota, pastDue } = w;
  // Rôles personnalisés (mig. 219) : proposés par le guide si leur lecture réussit.
  const guideViewer: GuideViewer = { can: access.permissions.can, isAdmin, isOwner, customRolesAvailable: !rolesUnavailable };
  const headerActions = (compact: boolean) => (
    <>
      <OrgNotificationsBell orgId={myOrg.id} members={members} />
      {/* Aperçu seul : ailleurs, chaque page a son bouton. Espace en pause (quota dépassé) : on n'y crée rien. */}
      {tab === 'overview' && !overQuota && (
        <Suspense fallback={null}>
          <OrgCreateMenu
            compact={compact} can={access.permissions.can} org={myOrg} members={members}
            currentUserId={userId} isAdmin={isAdmin} canInvite={w.canInvite} seatsFull={seatsFull}
          />
        </Suspense>
      )}
    </>
  );

  return (
    <div className="m-page m-org max-w-[1600px] mx-auto max-md:min-h-full max-md:px-gutter max-md:pt-2 md:px-6 pb-6">
      {/* Mobile : la section ouverte en titre ; l'organisation titre l'Aperçu. */}
      <MobileHeader
        title={tab === 'overview' ? myOrg.name : <>{sectionTitle(tab, t)}<span className="sr-only">, {myOrg.name}</span></>}
        subtitle={tab === 'overview' ? `${tpOrgAdmin('page.memberCount', members.length)}${myOrg.industry ? ` · ${myOrg.industry}` : ''}` : undefined}
        actions={<>{headerActions(true)}<span id={ORG_HEADER_SLOT} className="contents" /></>}
      />

      <OrgDesktopHeader org={myOrg} tab={tab} actions={headerActions(false)} />

      <OrgSubscriptionBanners
        orgId={myOrg.id}
        memberCount={members.length}
        showPastDue={isOwner && !isDemo && pastDue}
        showSeatsFull={seatsFull && !overQuota}
      />

      {/* Mobile : les sections en onglets. Desktop : la barre de gauche (`OrgSidebar`). */}
      <OrgSectionNav orgId={myOrg.id} userId={userId} access={access} activeId={tab} onSearch={openSearch} />

      <div className={contentClass(tab, sectionLocked)}>
      {!overQuota && !teamId && (tab === 'teams' || tab === 'members') && <OrgTeamsViews active={tab} />}

      {/* Contenu */}
      {/* Une seule frontière Suspense pour tout le contenu : les onglets sont
          exclusifs, et le fallback est choisi d'après l'onglet demandé — celui
          de l'onglet Tâches ressemble à sa table, celui des Statistiques à ses
          tuiles. Un fallback générique pour tous aurait fait clignoter une
          forme qui n'est pas celle qui arrive. */}
      {/* Vidéo d'accueil : d'elle-même en entreprise réelle, sur lien en démo. */}
      <OrgWelcomeGate
        orgId={myOrg.id} orgName={myOrg.name} userId={userId ?? ''} members={members} isDemo={isDemo}
        arrivedBare={arrivedBare} hasEntityParam={hasEntityParam}
      >
      <Suspense fallback={<div className={fallbackClass(tab)}>{tabFallback(tab, tOrgAdmin)}</div>}>
      {sectionLocked ? (
        <OrgOverQuotaLock
          memberCount={members.length}
          quota={seatsQuota ?? members.length}
          excess={membersOverQuota(members.length, access.subscription)}
          canManageMembers={isAdmin || isOwner}
          canChangePlan={isOwner}
          onManageMembers={() => setTab('members')}
          onChangePlan={() => setTab('billing')}
        />
      ) : (
        // `key` : l'Aperçu reste monté quand on change d'organisation ; ses états
        // locaux (annonce, disposition en cours) ne doivent pas suivre.
        <OrgSectionContent key={myOrg.id} tab={tab} ctx={w} setTab={setTab} />
      )}
      </Suspense>
      </OrgWelcomeGate>
      </div>

      {/* Guide : ouvert depuis le menu du compte ou la feuille « Plus ». */}
      <OrgGuideLauncher viewer={guideViewer} openAtMount={openGuide} />

      {/* Liens profonds : `?task=`, `?member=`, `?project=`, `?okr=`, `?team=`
          ouvrent leur fiche quelle que soit la section affichée. */}
      {hasEntityParam && !overQuota && (
        <Suspense fallback={null}>
          <OrgPageOverlays
            deepLink={{ orgId: myOrg.id, section: teamId ? 'teams' : tab, members, currentUserId: userId, isAdmin, canEditDependencies: w.canEditDependencies }}
          />
        </Suspense>
      )}
    </div>
  );
}

const OrganizationPage = () => {
  const { user } = useAuth();
  // Section active = segment de chemin (`billing` : route sans entrée de navigation, retour Stripe). `entityId` : second segment, page d'une équipe (`/entreprise/teams/<id>`).
  const { section, entityId } = useParams<{ section?: string; entityId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const urlTab: OrgTab = isOrgSectionSegment(section) ? section : 'overview';
  const isDemo = useIsDemo();
  // Décidé À L'ARRIVÉE, une fois : l'accueil membre ne s'ouvre que si l'on ARRIVE sans paramètre d'adresse (relue à chaque rendu, elle s'ouvrirait par-dessus l'écran voulu). Même règle que `FirstRunSetup`.
  const [arrivedBare] = useState(() => searchParams.toString() === '');
  const openGuide = useGuideOpenSignal(searchParams, setSearchParams);
  const { activeOrg: myOrg, isLoading } = useActiveOrganization();

  // `/entreprise?tab=X` → `/entreprise/X`, autres paramètres conservés. ⚠️ À GARDER POUR TOUJOURS : Stripe renvoie sur `?tab=billing&checkout=success`, les e-mails `renewal-notice` portent `?tab=billing`. Avant l'attente de l'organisation. Passe par `safeRedirectPath` (no-open-redirect.test.ts).
  const legacyTarget = safeRedirectPath(legacyOrgTabRedirect(searchParams));
  if (legacyTarget) return <Navigate to={legacyTarget} replace />;
  // Segment inconnu → aperçu ; second segment hors équipe → la section (segments de chemin seulement).
  const route = resolveOrgRoute(section, entityId);
  if (route.redirect !== null) return <Navigate to={route.redirect} replace />;

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[rgb(var(--color-accent))]" />
      </div>
    );
  }

  // Non-membre : pas d'espace entreprise → dashboard.
  if (!myOrg) return <Navigate to="/dashboard" replace />;

  // Sans `replace` : chaque section est une page, le bouton précédent y revient.
  const setTab = (id: OrgTab) => navigate(orgSectionPath(id));

  return (
    <OrgWorkspace
      org={myOrg}
      user={user}
      urlTab={urlTab}
      teamId={route.teamId}
      setTab={setTab}
      isDemo={isDemo}
      arrivedBare={arrivedBare}
      openGuide={openGuide}
      hasEntityParam={['task', 'member', 'project', 'okr', 'team'].some((k) => searchParams.has(k))}
    />
  );
};

export default OrganizationPage;
