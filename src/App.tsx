import React, { Suspense, lazy, useLayoutEffect } from 'react';
import { AppErrorBoundary } from '@/components/AppErrorBoundary';
import { Routes, Route, Navigate, useLocation } from 'react-router';
import { useAuth } from '@/modules/auth/AuthContext';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { loadSonner } from '@/lib/toast';
import { MotionConfig } from 'framer-motion';
import { installMobileFocusRecovery } from '@/lib/mobileFocus';
import { installExpiredSessionRecovery } from '@/lib/expired-session';
import { shouldRetryIdempotentMutation, shouldRetryMutation, shouldRetryQuery } from '@/lib/query-retry';
import { IDEMPOTENT_WRITE } from '@/lib/idempotent-writes';
import { localeStore, useLocale } from '@/i18n/store';
import { loadContentLocale } from '@/content/load-locale.mjs';
import { routeSlug } from '@/i18n/routes';
// ⚠️ `lazy-namespaces.guard.test.ts` lit les appels `lazyWithRetry` D'ICI : les listes de catalogues ci-dessous sont la source de vérité par route.
import { lazyWithRetry } from '@/lib/lazy-with-retry';

import { getLastVisitedPage } from '@/modules/ui-states';
import { useSharedTasksRealtime } from '@/modules/tasks/useSharedTasksRealtime';
import { useOrgInboxRealtime } from '@/modules/organizations/useOrgInboxRealtime';
import { useFriendsInboxRealtime } from '@/modules/friends/useFriendsInboxRealtime';
// Import `/react` (pas `/next` — réservé aux apps Next.js) : ce projet est
// Vite + React Router, hébergé sur Vercel (cf. vercel.json).
import { Analytics } from '@vercel/analytics/react';
import { useCookieConsent } from '@/lib/use-cookie-consent';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { useDocumentTheme } from '@/hooks/useDocumentTheme';

// Providers
import { AuthProvider } from '@/modules/auth/AuthContext';
import { ActiveOrgProvider, useActiveOrganization } from '@/modules/organizations';
import { BillingProvider } from '@/modules/billing/billing.context';
import ProtectedRoute from '@/components/ProtectedRoute';
import CookieBanner from '@/components/CookieBanner';
import NewVersionBanner from '@/components/NewVersionBanner';
import ShareInviteClaimer from '@/components/ShareInviteClaimer';
import { releasePrerenderHero } from '@/lib/prerender-hero';
import BootScreen from '@/components/BootScreen';
import { isOrgPath } from '@/components/organization/deep-link.helpers';
// CommandPalette ne rend que sur Ctrl/Cmd+K : lazy, fallback null (invisible tant qu'elle n'est pas ouverte).
// `org` et `overlays` attendus avant montage : `useT` fige son catalogue au premier rendu (sinon clés brutes).
const CommandPalette = lazyWithRetry(() => import('@/components/CommandPalette'), ['org', 'overlays']);

// Sonner hors du chemin critique : `<Toaster>` ne peint rien sans toast. Import par `loadSonner()`, le MÊME que la façade `@/lib/toast` (un chunk, une instance).
// ⚠️ Il lui faut son PROPRE `<Suspense>` : suspendre sur la frontière des routes cacherait la page.
const Toaster = lazy(() => loadSonner().then((m) => ({ default: m.Toaster })));

/** Toast sans type (rappel d'échéances) : les couleurs des cartes de l'app. */
const TOAST_COLORS = {
  '--normal-bg': 'rgb(var(--color-surface))',
  '--normal-text': 'rgb(var(--color-text-primary))',
  '--normal-border': 'rgb(var(--color-border))',
} as React.CSSProperties;

/** L'accueil entreprise (`/entreprise/onboarding`) a une DA nuit FIXE : ses toasts sont sombres. Ailleurs, le thème choisi dans l'app, jamais `system` : c'est celui de Windows ou du téléphone. */
const ThemedToaster = () => {
  const { pathname } = useLocation();
  const isMobile = useIsMobile();
  const nuit = pathname.endsWith('/entreprise/onboarding');
  const clair = useDocumentTheme() === 'light';
  return (
    <Toaster
      // Téléphone : au-dessus de la barre d'onglets, jamais sur les commandes de l'en-tête.
      position={isMobile ? 'bottom-center' : 'top-right'}
      mobileOffset={{ bottom: 'calc(76px + env(safe-area-inset-bottom))' }}
      richColors
      closeButton
      theme={nuit || !clair ? 'dark' : 'light'}
      style={nuit ? undefined : TOAST_COLORS}
      toastOptions={{
        duration: 3000,
      }}
    />
  );
};

// Pages lazy. Le second argument est la liste des catalogues i18n du SOUS-ARBRE de la page : `npm run i18n:namespaces` après tout déplacement de composant.
const LandingPage = lazyWithRetry(() => import('@/pages/LandingPage'), ['landing', 'overlays', 'seo']);
const LoginPage = lazyWithRetry(() => import('@/pages/LoginPage'), ['overlays', 'seo']);
const SignupPage = lazyWithRetry(() => import('@/pages/SignupPage'), ['overlays', 'seo']);
const ForgotPasswordPage = lazyWithRetry(() => import('@/pages/ForgotPasswordPage'), ['seo']);
const ResetPasswordPage = lazyWithRetry(() => import('@/pages/ResetPasswordPage'), ['seo']);
const DashboardPage = lazyWithRetry(() => import('@/pages/DashboardPage'), ['dashboard', 'eventModal', 'okr', 'org', 'orgAdmin', 'overlays', 'taskModal', 'tasks']);
const TasksPage = lazyWithRetry(() => import('@/pages/TasksPage'), ['eventModal', 'org', 'overlays', 'taskModal', 'tasks', 'tutorials']);
const AgendaPage = lazyWithRetry(() => import('@/pages/AgendaPage'), ['agenda', 'eventModal', 'org', 'overlays', 'taskModal', 'tasks', 'tutorials']);
const HabitsPage = lazyWithRetry(() => import('@/pages/HabitsPage'), ['eventModal', 'habits', 'overlays', 'premium', 'tasks', 'tutorials']);
const OKRPage = lazyWithRetry(() => import('@/pages/OKRPage'), ['eventModal', 'okr', 'org', 'overlays', 'taskModal', 'tasks', 'tutorials']);
const StatisticsPage = lazyWithRetry(() => import('@/pages/StatisticsPage'), ['dashboard', 'overlays', 'premium', 'statistics']);
// `tasks` : DataTab et `csv-export.ts` importent le BARREL `@/modules/lists` (`listKeys`), qui charge `delete-flow.hooks.ts` et `translator('tasks')` (`npm run i18n:namespaces -- --pages`).
const SettingsPage = lazyWithRetry(() => import('@/pages/SettingsPage'), ['csv', 'org', 'overlays', 'settings', 'tasks']);
// Profil social (mig. 270) : onglets Profil, Votre activité, Amis.
const ProfilePage = lazyWithRetry(() => import('@/pages/ProfilePage'), ['overlays', 'profile', 'weeklyShare', 'org', 'tasks', 'settings']);
const GuidePage = lazyWithRetry(() => import('@/pages/GuidePage'), ['guide', 'seo']);
const MentionsLegalesPage = lazyWithRetry(() => import('@/pages/MentionsLegalesPage'), ['legal', 'seo']);
const PolitiqueConfidentialitePage = lazyWithRetry(() => import('@/pages/PolitiqueConfidentialitePage'), ['legal', 'legalPrivacy', 'seo']);
const CGUPage = lazyWithRetry(() => import('@/pages/CGUPage'), ['legal', 'legalTerms', 'seo']);
// `tasks` : même mécanisme que `SettingsPage` (`usePreviewShareLink` importe le barrel `@/modules/lists`).
const InvitePage = lazyWithRetry(() => import('@/pages/InvitePage'), ['invite', 'overlays', 'tasks']);
const WeeklyReportPage = lazyWithRetry(() => import('@/pages/WeeklyReportPage'), ['overlays', 'weeklyShare']);
const PublicWeeklyPage = lazyWithRetry(() => import('@/pages/PublicWeeklyPage'), ['overlays', 'weeklyShare']);
const AdminPage = lazyWithRetry(() => import('@/pages/AdminPage'), ['admin', 'overlays']);
const OrganizationOnboardingPage = lazyWithRetry(() => import('@/pages/OrganizationOnboardingPage'), ['onboarding', 'org', 'overlays', 'portfolio']);
const OrganizationPage = lazyWithRetry(() => import('@/pages/OrganizationPage'), ['csv', 'eventModal', 'okr', 'org', 'orgAdmin', 'orgGuide', 'overlays', 'portfolio', 'tasks']);
const ClaimOrgInvitePage = lazyWithRetry(() => import('@/pages/ClaimOrgInvitePage'), ['org', 'overlays']);
const NotFoundPage = lazyWithRetry(() => import('@/pages/NotFoundPage'), ['seo']);
// Profil `@pseudo` public (mig. 270) : `seo` pour la page introuvable qu'il rend hors `@…`.
const PublicProfilePage = lazyWithRetry(() => import('@/pages/PublicProfilePage'), ['overlays', 'profile', 'seo']);
/** Page éditoriale : attend aussi le contenu de la langue chargé à part (croate). */
const withContentLocale = <T,>(page: Promise<T>): Promise<T> =>
  Promise.all([page, loadContentLocale(localeStore.locale)]).then(([m]) => m);
const BlogIndexPage = lazyWithRetry(() => withContentLocale(import('@/pages/BlogIndexPage')), ['landing', 'seo']);
const HabitTrackerToolPage = lazyWithRetry(() => import('@/pages/tools/HabitTrackerToolPage'), ['landing', 'seo', 'overlays', 'tools']);
const TodoListToolPage = lazyWithRetry(() => import('@/pages/tools/TodoListToolPage'), ['landing', 'seo', 'overlays', 'tools']);
const WeeklyPlannerToolPage = lazyWithRetry(() => import('@/pages/tools/WeeklyPlannerToolPage'), ['landing', 'seo', 'overlays', 'tools']);
const PomodoroToolPage = lazyWithRetry(() => import('@/pages/tools/PomodoroToolPage'), ['landing', 'seo', 'overlays', 'tools']);
const OkrGeneratorPage = lazyWithRetry(() => import('@/pages/OkrGeneratorPage'), ['landing', 'seo', 'overlays', 'tools']);
const EisenhowerToolPage = lazyWithRetry(() => import('@/pages/EisenhowerToolPage'), ['landing', 'seo', 'overlays', 'tools']);
const TemplatesIndexPage = lazyWithRetry(() => withContentLocale(import('@/pages/TemplatesIndexPage')), ['landing', 'seo']);
const BlogArticlePage = lazyWithRetry(() => withContentLocale(import('@/pages/BlogArticlePage')), ['landing', 'seo']);
const AProposPage = lazyWithRetry(() => import('@/pages/AProposPage'), ['landing', 'seo']);
const UseCasePage = lazyWithRetry(() => withContentLocale(import('@/pages/UseCasePage')), ['landing', 'seo']);

// Lazy load Layout. Il enveloppe TOUTES les routes protégées : son `org` est
// donc chargé une seule fois pour toute la session connectée, et les pages
// qu'il contient le retrouvent déjà en mémoire.
const Layout = lazyWithRetry(() => import('@/components/Layout'), ['bugReport', 'org', 'overlays', 'tasks']);

// Query client config optimized
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5,    // 5 minutes
      gcTime: 1000 * 60 * 30,      // 30 minutes
      // Prédicat dans `@/lib/query-retry` (avec ses tests).
      retry: shouldRetryQuery,
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 3000),
      refetchOnWindowFocus: false,
      // `networkMode: 'always'` : `navigator.onLine` est peu fiable sur Safari mobile (faux « hors ligne » après un passage en arrière-plan) et laisserait TasksPage/HabitsPage sur leur squelette (faille).
      networkMode: 'always',
    },
    mutations: {
      // Jamais rejouée par défaut ; les écritures idempotentes ont leur reprise ci-dessous.
      retry: shouldRetryMutation,
      networkMode: 'always',
    },
  },
});

queryClient.setMutationDefaults([IDEMPOTENT_WRITE], { retry: shouldRetryIdempotentMutation });

installMobileFocusRecovery(queryClient);
// Jeton expiré (`PGRST303`) : relire la session une fois au lieu de sonder à vide (`@/lib/expired-session`).
installExpiredSessionRecovery(queryClient);

// Pendant le boot (auth en cours, chunks en vol), on n'affiche rien :
// le body garde son fond thémé, pas d'écran « Chargement... » plein écran.

// Page loading fallback
const PageLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-[rgb(var(--color-accent-solid))]"></div>
  </div>
);

// AppErrorBoundary ICI aussi : le Layout, lazy, parent de toutes les pages protégées. Fallback plein cadre (pas null) : c'est une coquille de page.
const LayoutWithSuspense = () => (
  <AppErrorBoundary>
    <Suspense fallback={null}>
      <Layout />
    </Suspense>
  </AppErrorBoundary>
);

// Copie d'une page de contenu, rendue au build (src/prerender/content-copy.tsx) dans `#lp-hero`. Frère de la page dans la même frontière Suspense : elle ne se commite qu'avec elle. Sans effet sans copie.
const ReleveCopie: React.FC = () => {
  useLayoutEffect(() => {
    releasePrerenderHero();
  }, []);
  return null;
};

// Page PUBLIQUE : son chunk se charge derrière le spinner de démarrage, rendu
// par React à l'identique (`BootScreen`) : pas un second spinner différent.
// Une page de contenu peint sa copie par-dessus jusqu'à ce qu'elle arrive.
const PublicPageWithSuspense: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppErrorBoundary>
    <Suspense fallback={<BootScreen />}>
      {children}
      <ReleveCopie />
    </Suspense>
  </AppErrorBoundary>
);

// Page wrapper with Suspense
const PageWithSuspense: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AppErrorBoundary>
    <Suspense fallback={<PageLoader />}>
      {children}
    </Suspense>
  </AppErrorBoundary>
);

// Pages protégées éligibles à la réouverture « dernière page visitée » (#34).
const RESUMABLE_PAGES = ['/dashboard', '/tasks', '/agenda', '/habits', '/okr', '/statistics', '/settings', '/entreprise'];

// Les sections entreprise sont des routes (`/entreprise/projects`) : validées
// contre la liste des sections, jamais contre un préfixe libre — la valeur
// relue vient du stockage local (cf. no-open-redirect.test.ts).
const isResumablePage = (path: string) => RESUMABLE_PAGES.includes(path) || isOrgPath(path);

/**
 * Squelette de la landing : occupe la place du hero dans ses couleurs (sombres), car le `PageLoader` par défaut suit le thème de l'app. Sans animation, en `div` dans le chunk d'entrée : il s'affiche AVANT tout le reste.
 */
const LandingSkeleton = () => (
  <div
    className="min-h-[100dvh] bg-white"
    aria-hidden="true"
  >
    <div className="mx-auto max-w-5xl px-4 pt-6">
      <div className="h-14 rounded-2xl bg-slate-900/[0.04]" />
    </div>
    {/* 🔴 CE SQUELETTE DOIT DÉCALQUER LE HERO, pas seulement en occuper la
        place. Il a décrit une mise en page à DEUX COLONNES — texte à gauche,
        fenêtre produit à droite, c'est-à-dire pendant
        que le hero, lui, était déjà centré. Un squelette qui annonce autre
        chose que ce qui arrive produit un saut de mise en page à l'endroit
        exact où il est censé l'éviter : la promesse glisse de la gauche vers
        le centre sous les yeux du visiteur.
        ⚠️ Il est peint AVANT le chunk de la page : le relire ne suffit pas à
        savoir s'il est juste, il faut le regarder pendant qu'il s'affiche
        (bridage CPU, onglet rechargé). */}
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 lg:pt-16">
      <div className="mx-auto flex max-w-4xl flex-col items-center">
        {/* Place de la tuile centrale du hero (les cinq tuiles vivent dans la
            couche de fond et entrent avec la page : le squelette ne les montre pas). */}
        <div className="mb-8 sm:mb-10 h-24" />
        <div className="w-full space-y-3">
          <div className="mx-auto h-[2.35rem] lg:h-[3.75rem] xl:h-[4.25rem] w-11/12 rounded-xl bg-slate-900/[0.06]" />
          <div className="mx-auto h-[2.35rem] lg:h-[3.75rem] xl:h-[4.25rem] w-10/12 rounded-xl bg-slate-900/[0.06]" />
        </div>
        <div className="mt-8 w-full max-w-xl space-y-2.5">
          <div className="mx-auto h-4 w-11/12 rounded bg-slate-900/[0.05]" />
          <div className="mx-auto h-4 w-9/12 rounded bg-slate-900/[0.05]" />
        </div>
        <div className="mt-9 flex gap-3">
          <div className="h-[3.25rem] w-52 rounded-full bg-blue-600/20" />
          <div className="h-[3.25rem] w-48 rounded-full bg-slate-900/[0.06]" />
        </div>
      </div>
    </div>
  </div>
);

/**
 * Racine publique : la landing sur deux chemins (`/` perso, `/entreprise-presentation` entreprise). Même composant à la même profondeur : React réconcilie par type, l'état de la landing survit à la navigation. Un connecté est redirigé dans l'app.
 */
const RootRoute = () => {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null;
  if (isAuthenticated) {
    // Une session que le script inline d'index.html n'a pas vue (retour OAuth
    // sur `/`) : la copie du hero du prérendu couvrirait l'app.
    releasePrerenderHero();
    // Rouvre l'app sur la dernière page quittée (mémorisée par Layout),
    // fallback dashboard si inconnue ou invalide.
    const last = getLastVisitedPage();
    const target = last && isResumablePage(last) ? last : '/dashboard';
    return <Navigate to={target} replace />;
  }
  // Fallback dédié : la landing est sombre, le fallback par défaut est clair.
  return (
    <AppErrorBoundary>
      <Suspense fallback={<LandingSkeleton />}>
        <LandingPage />
      </Suspense>
    </AppErrorBoundary>
  );
};

/**
 * Abonnement Realtime aux partages de tâches, monté UNE SEULE FOIS ici (un canal = un WebSocket) : il suit la session. Sans rendu, point d'ancrage de cycle de vie (C2).
 */
const SharedTasksRealtime: React.FC = () => {
  const { user, isDemo } = useAuth();
  useSharedTasksRealtime(isDemo ? undefined : user?.id);
  return null;
};

/**
 * Boîte de réception d'organisation en temps réel : mêmes contraintes que `SharedTasksRealtime`. Remplace trois `refetchInterval` permanents de `InboxMenu` (`docs/SCALABILITY.md` §3, mig. 118).
 */
const OrgInboxRealtime: React.FC = () => {
  const { user, isDemo } = useAuth();
  // L'organisation active sert au filtre ADMIN (`org_id`) : sans elle, les
  // demandes d'adhésion resteraient sondées sur toutes les pages.
  const { activeOrg } = useActiveOrganization();
  useOrgInboxRealtime(isDemo ? undefined : user?.id, isDemo ? undefined : activeOrg?.id);
  return null;
};

/**
 * Demandes d'amis et listes partagées en temps réel : mêmes contraintes que les hooks ci-dessus. Remplace les derniers `refetchInterval` permanents (`docs/SCALABILITY.md` §3, mig. 120).
 */
const FriendsInboxRealtime: React.FC = () => {
  const { user, isDemo } = useAuth();
  useFriendsInboxRealtime(isDemo ? undefined : user?.id);
  return null;
};

const AppRoutes = () => {
  // Locale servie pour ce montage : `basename` est figé au montage du routeur (src/i18n/bootstrap.ts), préfixe d'URL et slugs restent synchronisés.
  const activeLocale = useLocale();

  return (
  <Routes>
    {/* Racine — LandingPage publique, redirect /dashboard si connecté */}
    <Route index element={<RootRoute />} />

    {/* Public pages — accessibles sans authentification */}
    <Route path="welcome" element={<Navigate to="/" replace />} />
    <Route path="login" element={<PublicPageWithSuspense><LoginPage /></PublicPageWithSuspense>} />
    <Route path="signup" element={<PublicPageWithSuspense><SignupPage /></PublicPageWithSuspense>} />
    <Route path="forgot-password" element={<PublicPageWithSuspense><ForgotPasswordPage /></PublicPageWithSuspense>} />
    <Route path="reset-password" element={<PublicPageWithSuspense><ResetPasswordPage /></PublicPageWithSuspense>} />
    <Route path="guide" element={<PublicPageWithSuspense><GuidePage /></PublicPageWithSuspense>} />
    <Route path="blog" element={<PublicPageWithSuspense><BlogIndexPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('habitTrackerTool', activeLocale)} element={<PublicPageWithSuspense><HabitTrackerToolPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('todoListTool', activeLocale)} element={<PublicPageWithSuspense><TodoListToolPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('weeklyPlannerTool', activeLocale)} element={<PublicPageWithSuspense><WeeklyPlannerToolPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('pomodoroTool', activeLocale)} element={<PublicPageWithSuspense><PomodoroToolPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('okrGeneratorTool', activeLocale)} element={<PublicPageWithSuspense><OkrGeneratorPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('eisenhowerTool', activeLocale)} element={<PublicPageWithSuspense><EisenhowerToolPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('templates', activeLocale)} element={<PublicPageWithSuspense><TemplatesIndexPage /></PublicPageWithSuspense>} />
    <Route path="blog/:slug" element={<PublicPageWithSuspense><BlogArticlePage /></PublicPageWithSuspense>} />
    {/* Slugs publics localisés — cf. src/i18n/routes.ts.
        `basename` retire déjà le préfixe de locale, donc ces chemins restent
        relatifs ; seul le SLUG change selon la langue servie. Conséquence
        voulue : `/en/about` répond, `/en/a-propos` tombe en 404 — une seule URL
        canonique par langue et par page. */}
    <Route
      path={routeSlug('enterprisePresentation', activeLocale)}
      element={<RootRoute />}
    />
    <Route path={routeSlug('about', activeLocale)} element={<PublicPageWithSuspense><AProposPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('freelancers', activeLocale)} element={<PublicPageWithSuspense><UseCasePage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('students', activeLocale)} element={<PublicPageWithSuspense><UseCasePage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('managers', activeLocale)} element={<PublicPageWithSuspense><UseCasePage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('teams', activeLocale)} element={<PublicPageWithSuspense><UseCasePage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('legalNotice', activeLocale)} element={<PublicPageWithSuspense><MentionsLegalesPage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('privacy', activeLocale)} element={<PublicPageWithSuspense><PolitiqueConfidentialitePage /></PublicPageWithSuspense>} />
    <Route path={routeSlug('terms', activeLocale)} element={<PublicPageWithSuspense><CGUPage /></PublicPageWithSuspense>} />
    {/* Lien d'invitation de partage — public : pose le token puis redirige
        (login/signup si déconnecté) ; ShareInviteClaimer fait le claim. */}
    <Route path="invite/:token" element={<PublicPageWithSuspense><InvitePage /></PublicPageWithSuspense>} />
    {/* Lien d'invitation entreprise placé (v2) — public : la page gère
        elle-même l'état connecté/déconnecté + consentement RGPD. */}
    <Route path="org-invite/:token" element={<PublicPageWithSuspense><ClaimOrgInvitePage /></PublicPageWithSuspense>} />

    {/* Rapport hebdo partagé (mig. 268) — public, noindex sauf choix de l'auteur. */}
    <Route path="hebdo/:token" element={<PublicPageWithSuspense><PublicWeeklyPage /></PublicPageWithSuspense>} />

    {/* Protected routes — require authentication */}
    <Route element={<ProtectedRoute />}>
      {/* Onboarding entreprise — plein écran, hors Layout (pas de nav) */}
      <Route path="entreprise/onboarding" element={<PageWithSuspense><OrganizationOnboardingPage /></PageWithSuspense>} />
      <Route element={<LayoutWithSuspense />}>
        <Route path="dashboard" element={<PageWithSuspense><DashboardPage /></PageWithSuspense>} />
        <Route path="tasks" element={<PageWithSuspense><TasksPage /></PageWithSuspense>} />
        <Route path="agenda" element={<PageWithSuspense><AgendaPage /></PageWithSuspense>} />
        <Route path="habits" element={<PageWithSuspense><HabitsPage /></PageWithSuspense>} />
        <Route path="okr" element={<PageWithSuspense><OKRPage /></PageWithSuspense>} />
        <Route path="statistics" element={<PageWithSuspense><StatisticsPage /></PageWithSuspense>} />
        <Route path="profile" element={<PageWithSuspense><ProfilePage tab="profile" /></PageWithSuspense>} />
        <Route path="profile/activity" element={<PageWithSuspense><ProfilePage tab="activity" /></PageWithSuspense>} />
        <Route path="profile/friends" element={<PageWithSuspense><ProfilePage tab="friends" /></PageWithSuspense>} />
        <Route path="profile/friends/:userId" element={<PageWithSuspense><ProfilePage tab="friends" /></PageWithSuspense>} />
        <Route path="settings" element={<PageWithSuspense><SettingsPage /></PageWithSuspense>} />
        <Route path="weekly-report" element={<PageWithSuspense><WeeklyReportPage /></PageWithSuspense>} />
        {/* Espace entreprise — visible pour les membres d'une organisation */}
        {/* Une section = une route (`/entreprise/projects`), segment OPTIONNEL :
            une seule route, donc changer de section ne remonte pas la page.
            `entreprise/onboarding`, plus haut, est un segment STATIQUE : le
            routeur le préfère toujours à ce segment dynamique. */}
        {/* Second segment optionnel : la page d'une équipe,
            `/entreprise/teams/<id>` (audit Membres). Toujours la
            MÊME route, pour qu'ouvrir une équipe ne remonte pas la page ;
            `OrganizationPage` renvoie tout autre `/<section>/<x>` à la section. */}
        <Route path="entreprise/:section?/:entityId?" element={<PageWithSuspense><OrganizationPage /></PageWithSuspense>} />
        {/* Admin — URL non référencée (aucun lien dans l'UI), gating réel
            côté serveur : la RPC get_admin_stats rejette les non-admins. */}
        <Route path="admin" element={<PageWithSuspense><AdminPage /></PageWithSuspense>} />
        {/* Page premium déplacée dans code-mort/ : la route redirige toujours. */}
        <Route path="premium" element={<Navigate to="/" replace />} />
      </Route>
    </Route>

    {/* Fallback */}
    {/* Profil public `/@pseudo` (mig. 270) : segment dynamique, la page rend l'introuvable hors `@…`. */}
    <Route path=":handle" element={<PublicPageWithSuspense><PublicProfilePage /></PublicPageWithSuspense>} />
    <Route path="*" element={<PublicPageWithSuspense><NotFoundPage /></PublicPageWithSuspense>} />
  </Routes>
  );
};

/**
 * Mesure d'audience Vercel : montée UNIQUEMENT après acceptation explicite. Elle réagit au store (accepter la monte sans rechargement) ; refuser ne la monte jamais, du JavaScript évalué ne se décharge pas.
 */
function ConsentedAnalytics() {
  const consent = useCookieConsent();
  return consent === 'accepted' ? <Analytics /> : null;
}

const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ActiveOrgProvider>
        <BillingProvider>
          {/* ⚠️ Plus de <TooltipProvider> ici, et ce n'est PAS un oubli.
              Le composant `Tooltip` de `ui/tooltip.tsx` fournit déjà son propre
              provider (motif shadcn v4), avec le MÊME `delayDuration = 0` :
              celui-ci était redondant, et il traînait tout `@radix-ui/react-tooltip`
              + `floating-ui` — 113 ko bruts — dans le chunk d'entrée, pour un
              seul consommateur, déjà lazy.
              🔴 Ne pas le remettre « par sécurité » : un tooltip sans provider
              lève à l'affichage, ça se voit tout de suite. */}
          <>
            {/* reducedMotion="user" : respecte `prefers-reduced-motion` du système
                pour TOUTES les animations Framer Motion (transforms réduits, pas
                de mouvement décoratif). Exigence WCAG 2.3.3 / EAA. */}
            <MotionConfig reducedMotion="user">
            <Suspense fallback={null}>
              <ThemedToaster />
            </Suspense>
            {/* Défense en profondeur autour des SATELLITES de l'app.
                Ces trois-là sont montés au niveau App, donc au-dessus de tout
                boundary de page : un throw dans l'un d'eux emportait
                l'application entière.
                C'est exactement ce qui est arrivé avec le canal Realtime — le
                constructeur `WebSocket` lève « The operation is insecure » dans
                un navigateur qui bloque les WebSockets, et l'écran devenait
                noir à chaque visite. La cause est traitée dans
                `useSharedTasksRealtime`, mais aucun de ces composants ne mérite
                de pouvoir tuer l'app : `fallback={null}` les fait disparaître
                en silence.
                `AppRoutes` reste HORS de ce boundary — c'est l'application. */}
            <AppErrorBoundary fallback={null}>
              <SharedTasksRealtime />
            </AppErrorBoundary>
            <AppErrorBoundary fallback={null}>
              <OrgInboxRealtime />
            </AppErrorBoundary>
            <AppErrorBoundary fallback={null}>
              <FriendsInboxRealtime />
            </AppErrorBoundary>
            <AppRoutes />
            <AppErrorBoundary fallback={null}>
              <CookieBanner />
              {/* Onglet resté ouvert sur un bundle périmé — 91,5 % du trafic
                  Supabase venait de deux onglets dans ce cas.
                  Monté ici, une seule fois : c'est une propriété de
                  l'application, pas d'un écran. */}
              <NewVersionBanner />
              {/* Popup d'invitation de partage — niveau App pour survivre aux
                  changements de route (claim après login OU fin d'inscription). */}
              <ShareInviteClaimer />
              {/* Rappel du dimanche du partage hebdo (`WeeklyReportReminder`) masqué
                  par décision d'Axel (profil social, mig. 270) : le code reste. */}
            </AppErrorBoundary>
            {/* AppErrorBoundary ici, PAS seulement le Suspense : un chunk périmé
                (déploiement récent, vieil index.html en cache) fait échouer ce
                lazy() en dehors de toute route — sans boundary à ce niveau,
                l'erreur remonte jusqu'à la racine et blanchit TOUTE l'app,
                alors que la palette de commandes n'est qu'un raccourci
                secondaire (Ctrl/Cmd+K). */}
            <AppErrorBoundary fallback={null}>
              <Suspense fallback={null}>
                <CommandPalette />
              </Suspense>
            </AppErrorBoundary>
            <ConsentedAnalytics />
            </MotionConfig>
          </>
        </BillingProvider>
        </ActiveOrgProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
