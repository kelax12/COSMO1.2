// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Les onglets entreprise déstructuraient `const { data = [] }` sans jamais
// lire `isLoading`. Pendant le premier fetch ils rendaient donc leur état VIDE
// comme s'il s'agissait de la vérité : « Aucune tâche pour l'instant » sur
// l'Aperçu, et surtout un tableau de bord annonçant 0 tâche / 0 % à un manager
// avant d'afficher ses vrais chiffres.
//
// Ce test garde exactement ça : pendant le chargement, aucune affirmation.
// Il ne vérifie pas qu'un squelette est joli, il vérifie qu'une PHRASE FAUSSE
// n'est pas à l'écran. C'est pour ça que les assertions portent sur les
// libellés d'état vide, pas sur la présence du placeholder seul.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';

/** Pilote partagé : chaque test décide si les requêtes ont répondu. */
let loading = true;

const q = <T,>(data: T) => ({ data, isLoading: loading });

vi.mock('@/modules/team-projects', () => ({
  useTeamProjects: () => q([]),
  useTeamProjectTaskStats: () => q([]),
  useTeamTasks: () => q([]),
  useTeamTaskWorkingSet: () => q([]),
  // Lectures ciblées de l'Aperçu (2026-09-24).
  useTeamTaskSlice: () => q([]),
  useTeamTaskDependencies: () => q([]),
  useTeamProjectMembers: () => q([]),
  // Droit du validateur désigné, demandé par « À décider ».
  useCanDecideAsValidator: () => false,
  useDecideTeamTaskReview: () => ({ mutate: vi.fn() }),
  useOrgActivity: () => q([]),
  TEAM_TASKS_READ_LIMIT: 1000,
  useUpdateTeamTask: () => ({ mutate: vi.fn(), mutateAsync: vi.fn() }),
  // Actions groupées de « Mes tâches » (cohérence globale, 2026-09-25).
  useDeleteTeamTask: () => ({ mutate: vi.fn() }),
  useRestoreTeamTask: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/modules/team-okrs', () => ({ useTeamOKRs: () => q([]), useKRProjects: () => q([]) }));
vi.mock('@/modules/org-teams', () => ({ useOrgTeams: () => q([]), useOrgTeamMembers: () => q([]) }));
vi.mock('@/modules/events', () => ({ useUpcomingEvents: () => [] }));
// Widget « Invitations en attente » du modèle administrateur (Aperçu en widgets, 2026-10-19).
vi.mock('@/modules/organizations/governance.hooks', () => ({
  useEmailInvitations: () => q([]),
  // « Faire la revue », dans « À décider » : date de la dernière revue.
  useWeeklyReviews: () => q([]),
  useResendInvitation: () => ({ mutate: vi.fn() }),
}));
vi.mock('@/modules/organizations', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/organizations')>()),
  useOrgNotifications: () => ({ data: [] }),
  useOrgMembers: () => ({ data: [] }),
  useOrgJoinRequests: () => ({ data: [] }),
  useMyOrgPermissions: () => ({ can: {}, canAssign: () => true }),
}));

// Importés APRÈS les mocks (hoistés par vitest, mais l'ordre reste lisible).
const { default: MyWorkTab } = await import('./MyWorkTab');
const { default: TeamOverviewTab } = await import('./TeamOverviewTab');

const MEMBERS = [
  { orgId: 'o1', userId: 'u1', role: 'admin' as const, managerId: null, joinedAt: '2026-01-01', displayName: 'Vous', email: 'a@b.c' },
];

const renderIn = (ui: React.ReactElement) => render(
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <MemoryRouter>{ui}</MemoryRouter>
  </QueryClientProvider>,
);

describe('onglets entreprise — aucune affirmation pendant le chargement', () => {
  // `org` n'est pas eager depuis le découpage des catalogues : sans ça, `t()`
  // rend les clés brutes et les assertions porteraient sur « myWork.emptyTitle ».
  beforeAll(async () => {
    await ensureNamespaces(['org'], 'fr');
    // Le chunk paresseux des blocs de l'Aperçu se transforme en plus d'1 s sous
    // charge : plus que le délai par défaut de `waitFor`, qui lisait alors le
    // squelette du Suspense et échouait sans que rien ne soit cassé. Préchargé
    // ici, `lazy` se résout au tick suivant ; l'assertion reste la même.
    await import('./MyWorkSections');
  });

  beforeEach(() => {
    loading = true;
  });

  it('Aperçu : pas d’état vide tant que les requêtes n’ont pas répondu', () => {
    renderIn(<MyWorkTab orgId="o1" members={MEMBERS} currentUserId="u1" canEditDependencies />);

    expect(screen.queryByText(/Aucune tâche/i)).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('Aperçu : l’état vide revient une fois le chargement terminé', async () => {
    loading = false;
    renderIn(<MyWorkTab orgId="o1" members={MEMBERS} currentUserId="u1" canEditDependencies />);

    // Données réellement vides : là, le message est VRAI, il doit s'afficher.
    // `getAllBy` : l'écran vide et la checklist de démarrage le disent tous deux.
    // Les blocs peints arrivent dans leur propre chunk (`MyWorkSections`) : on
    // attend qu'il soit là, sinon on lirait le squelette de son Suspense.
    // Pas d'attente sur `status` : « À décider » garde sa zone d'annonce montée.
    expect(await screen.findByText(/Rien à décider/)).toBeTruthy();
  });

  it('Statistiques : aucun chiffre affiché tant que les requêtes chargent', () => {
    renderIn(
      <TeamOverviewTab orgId="o1" members={MEMBERS} isAdmin currentUserId="u1" />,
    );

    // Le « 0 % » de la carte de synthèse est LE zéro faux qui a motivé ce test.
    expect(screen.queryByText(/0\s*%/)).toBeNull();
    expect(screen.getByRole('status')).toBeTruthy();
  });

  it('Statistiques : le sélecteur de période reste utilisable pendant le chargement', () => {
    renderIn(
      <TeamOverviewTab orgId="o1" members={MEMBERS} isAdmin currentUserId="u1" />,
    );

    // Le chargement gèle les chiffres, pas la navigation : un garde posé trop
    // haut aurait fait disparaître la barre de période et fait sauter la page.
    expect(screen.getByRole('tablist')).toBeTruthy();
  });
});
