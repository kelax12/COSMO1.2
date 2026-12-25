// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Onglet « Tâches » de l'espace entreprise (vague 15.2, TST-02)
//
// Le vrai composant, les vrais hooks React Query, les vrais dépôts de démo
// (`localStorage`, « Nova Studio ») : seule la session est simulée. Ce que
// vérifie ce fichier est ce que voit la personne : la liste, les états vide et
// de chargement, la recherche, le coche, la fiche et les droits.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, within, waitFor, fireEvent, cleanup } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, denyPermissions, lazyT,
  session, fakeAuth, ORG_ID, ADMIN_ID, MEMBER_ID,
} from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';
import { TEAM_PROJECTS_STORAGE_KEY, TEAM_TASKS_STORAGE_KEY } from '@/modules/team-projects/constants';
import type { TeamTask } from '@/modules/team-projects';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));

import TeamTasksTab from './TeamTasksTab';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';

const org = lazyT('org');
const pf = lazyT('portfolio');

let members: OrgMember[] = [];

beforeAll(async () => {
  await warmDemoCaches();
});

beforeEach(async () => {
  // jsdom mesure toute ligne à 0 px : le virtualiseur sauterait le haut de la liste.
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(20);
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});

const renderTab = () =>
  renderApp(
    <TeamTasksTab orgId={ORG_ID} members={members} currentUserId={session.userId} canEditDependencies={false} isAdmin={session.userId === ADMIN_ID} />,
    { route: '/entreprise/tasks' },
  );

/** Les tâches telles que le dépôt de démonstration les a écrites. */
const storedTeamTasks = () => JSON.parse(localStorage.getItem(TEAM_TASKS_STORAGE_KEY) ?? '[]') as TeamTask[];

const search = (value: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: org.t('projects.tasksTabSearchAria') }), { target: { value } });

describe('TeamTasksTab, rendu des données', () => {
  it('montre les tâches ouvertes de l’organisation et cache les terminées par défaut', async () => {
    renderTab();

    expect(await screen.findByText("Maquettes de la page d'accueil")).toBeTruthy();
    expect(screen.getByText('Intégration du header responsive')).toBeTruthy();
    // Filtre par défaut « ouvertes » : une tâche terminée n'y figure pas.
    expect(screen.queryByText('Charte graphique validée')).toBeNull();
  });

  it('annonce un chargement avant les premières données, jamais « aucun projet »', async () => {
    renderTab();

    expect(screen.getByRole('status', { name: org.t('projects.tasksTabLoading') })).toBeTruthy();
    expect(screen.queryByText(org.t('projects.tasksTabNoProject'))).toBeNull();
    await screen.findByText('Kit presse');
    expect(screen.queryByRole('status', { name: org.t('projects.tasksTabLoading') })).toBeNull();
  });

  it('dit qu’il n’y a aucun projet quand l’organisation n’en a pas', async () => {
    localStorage.setItem(TEAM_PROJECTS_STORAGE_KEY, '[]');
    renderTab();

    expect(await screen.findByText(org.t('projects.tasksTabNoProject'))).toBeTruthy();
  });

  it('dit qu’aucune tâche ne correspond quand la recherche ne trouve rien', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    search('zzzzintrouvable');

    expect(await screen.findByText(org.t('projects.tasksTabEmpty'))).toBeTruthy();
    expect(screen.queryByText('Kit presse')).toBeNull();
  });
});

describe('TeamTasksTab, recherche et filtres', () => {
  it('filtre la liste sur le nom, sans accents ni casse', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    search('INTEGRATION');

    await waitFor(() => expect(screen.queryByText('Kit presse')).toBeNull());
    expect(screen.getByText('Intégration du header responsive')).toBeTruthy();
  });

  it('annonce le nombre de tâches affichées dès qu’un filtre est actif', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    search('kit');

    // Le total est le nombre de tâches CHARGÉES (ouvertes et terminées récemment), pas
    // celui du dépôt : on vérifie la forme « 1 tâche affichée sur N », N étant lu à l'écran.
    const shown = await screen.findByText(/^1 tâche affichée sur \d+$/);
    expect(Number(shown.textContent!.match(/(\d+)$/)![1])).toBeGreaterThanOrEqual(storedTeamTasks().filter((t) => !t.completed).length);
  });
});

describe('TeamTasksTab, actions sur une tâche', () => {
  it('coche une tâche : elle est écrite terminée dans le dépôt', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    const row = screen.getByText('Kit presse').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('checkbox', { name: org.t('projects.markComplete') }));

    await waitFor(() => expect(storedTeamTasks().find((t) => t.name === 'Kit presse')?.completed).toBe(true));
  });

  it('le nom se modifie sur place, sans ouvrir de fenêtre', async () => {
    renderTab();
    fireEvent.click(await screen.findByText('Kit presse'));
    expect(screen.getByDisplayValue('Kit presse')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('ouvre la fiche d’une tâche au clic sur la ligne', async () => {
    renderTab();
    fireEvent.click((await screen.findByText('Kit presse')).closest('td')!);

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getAllByDisplayValue('Kit presse').length).toBeGreaterThan(0);
  });

  it('ouvre la fiche de création au clic sur « Nouvelle tâche »', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    fireEvent.click(screen.getByRole('button', { name: org.t('projects.tasksTabNewTask') }));

    expect(await screen.findByRole('dialog')).toBeTruthy();
  });
});

describe('TeamTasksTab, droits en mode entreprise', () => {
  it('grise les assignés d’une tâche que la personne ne peut pas modifier', async () => {
    session.userId = MEMBER_ID;
    denyPermissions(MEMBER_ID, ['task.editAny']);
    const seeded = await new LocalStorageTeamProjectsRepository().getTasks(ORG_ID);
    localStorage.setItem(TEAM_TASKS_STORAGE_KEY, JSON.stringify(
      seeded.map((task) => (task.name === 'Kit presse' ? { ...task, createdBy: 'autre', assigneeIds: ['autre'] } : task)),
    ));
    renderTab();
    await screen.findByText('Kit presse');
    const button = () => screen.getByRole('button', { name: pf.t('taskTable.editAssigneesAria', { name: 'Kit presse' }) }) as HTMLButtonElement;
    await waitFor(() => expect(button().title).not.toBe(''));
    expect(button().disabled).toBe(true);
  });

  it('grise « Nouvelle tâche » et dit pourquoi pour un membre sans le droit de créer', async () => {
    session.userId = MEMBER_ID;
    denyPermissions(MEMBER_ID, ['task.create']);
    renderTab();
    await screen.findByText('Kit presse');

    // Une fois les droits chargés le bouton est ré-monté DANS l'enveloppe qui porte la raison :
    // on le relit, l'ancien nœud est détaché.
    const explanation = await screen.findByRole('note');
    expect(explanation.getAttribute('aria-label') ?? '').toMatch(/\S/);
    const button = screen.getByRole('button', { name: org.t('projects.tasksTabNewTask') }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);

    fireEvent.click(button);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('laisse « Nouvelle tâche » active à l’administrateur', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    expect((screen.getByRole('button', { name: org.t('projects.tasksTabNewTask') }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('TeamTasksTab, barre des tâches cochées', () => {
  const check = (name: string) =>
    fireEvent.click(screen.getByRole('checkbox', { name: org.t('projects.selectTask', { name }) }));
  const bar = () => screen.getByRole('toolbar', { name: pf.t('lot7Tasks.barAria') });
  const openAndPick = (opener: string, choice: string) => {
    fireEvent.click(within(bar()).getByRole('button', { name: opener }));
    fireEvent.click(within(bar()).getByRole('button', { name: choice }));
  };

  it('n’apparaît qu’une fois une tâche cochée, puis change le statut de chacune', async () => {
    renderTab();
    await screen.findByText('Kit presse');
    expect(screen.queryByRole('toolbar', { name: pf.t('lot7Tasks.barAria') })).toBeNull();

    check('Kit presse');
    check('Intégration du header responsive');
    openAndPick(pf.t('lot7Tasks.status'), org.t('projects.statusReview'));

    await waitFor(() => {
      const statuses = storedTeamTasks().filter((t) => ['Kit presse', 'Intégration du header responsive'].includes(t.name)).map((t) => t.status);
      expect(statuses).toEqual(['review', 'review']);
    });
    await waitFor(() => expect(screen.queryByRole('toolbar', { name: pf.t('lot7Tasks.barAria') })).toBeNull());
  });

  it('dit combien ont été modifiées et combien non, et garde cochées les refusées', async () => {
    renderTab();
    await screen.findByText('Kit presse');
    const refused = storedTeamTasks().find((t) => t.name === 'Kit presse')!.id;
    const original = LocalStorageTeamProjectsRepository.prototype.updateTask;
    const spy = vi.spyOn(LocalStorageTeamProjectsRepository.prototype, 'updateTask').mockImplementation(
      function (this: LocalStorageTeamProjectsRepository, id, input) {
        return id === refused ? Promise.reject(new Error('refusé')) : original.call(this, id, input);
      });

    check('Kit presse');
    check('Intégration du header responsive');
    openAndPick(pf.t('lot7Tasks.status'), org.t('projects.statusReview'));

    const expected = `${pf.tp('lot7Tasks.modified', 1)}, ${pf.tp('lot7Tasks.notModified', 1)}`;
    expect(await within(bar()).findByText(expected)).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: org.t('projects.selectTask', { name: 'Kit presse' }) }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('checkbox', { name: org.t('projects.selectTask', { name: 'Intégration du header responsive' }) }).getAttribute('aria-checked')).toBe('false');
    spy.mockRestore();
  });
});

describe('TeamTasksTab, groupes et filtres', () => {
  it('groupe par échéance par défaut, « En retard » en tête, et respecte un tri déjà choisi', async () => {
    renderTab();
    await screen.findByText('Kit presse');

    const header = (label: string) => screen.getByRole('button', { name: pf.t('taskTable.groupToggle', { name: label }) });
    const overdue = header(org.t('projects.deadlineGroupOverdue'));
    expect(overdue.closest('tbody')!.querySelector('tr')!.contains(overdue)).toBe(true);

    cleanup();
    renderApp(
      <TeamTasksTab orgId={ORG_ID} members={members} currentUserId={session.userId} canEditDependencies={false} isAdmin />,
      { route: '/entreprise/tasks?fGroup=priority' },
    );
    expect(await screen.findByRole('button', { name: /Priorité 1/, expanded: true })).toBeTruthy();
    expect(screen.queryByRole('button', { name: pf.t('taskTable.groupToggle', { name: org.t('projects.deadlineGroupOverdue') }) })).toBeNull();
  });

  it('retire un filtre actif par sa pastille', async () => {
    renderTab();
    await screen.findByText('Kit presse');
    const total = screen.getAllByRole('row').length;

    fireEvent.click(screen.getByRole('button', { name: pf.t('lot7Tasks.filters') }));
    const panel = screen.getByRole('region', { name: pf.t('lot7Tasks.panelAria') });
    fireEvent.click(within(panel).getByRole('button', { name: pf.t('lot7Tasks.noTeam') }));

    const remove = await screen.findByRole('button', {
      name: pf.t('lot7Tasks.removeFilter', { name: pf.t('lot7Tasks.chipTeam', { name: pf.t('lot7Tasks.noTeam') }) }),
    });
    fireEvent.click(remove);

    await waitFor(() => expect(screen.getAllByRole('row').length).toBe(total));
  });
});
