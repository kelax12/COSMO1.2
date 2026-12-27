// @vitest-environment jsdom
// Fiche de tâche d'équipe : le vrai composant et les vrais dépôts de démo.
// Seule la session est simulée.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { act, cleanup, screen, within, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, denyPermissions, lazyT,
  session, fakeAuth, MEMBER_ID,
} from '@/test/org-ui-harness';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject, TeamTask } from '@/modules/team-projects';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));

import TeamTaskModal from './TeamTaskModal';
import { setGuideDemoActive } from '@/lib/guide-demo-active';
import { readDemoNotifications } from '@/modules/organizations/notifications';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';

const org = lazyT('org');
const ORG = 'org-demo-1';

let members: OrgMember[] = [];
let projects: TeamProject[] = [];
let tasks: TeamTask[] = [];

beforeAll(async () => {
  await warmDemoCaches();
  // Chargé au premier dépliage : préchargé, sinon le test mesure la machine.
  await import('./TeamTaskMoreDetails');
});

beforeEach(async () => {
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
  const repo = new LocalStorageTeamProjectsRepository();
  projects = await repo.getProjects(ORG);
  tasks = await repo.getTasks(ORG);
});

const taskOf = (id: string) => tasks.find((x) => x.id === id) as TeamTask;

const openTask = (task: TeamTask) => {
  const onUpdate = vi.fn().mockResolvedValue(undefined);
  const onDelete = vi.fn();
  const onClose = vi.fn();
  renderApp(<TeamTaskModal task={task} projects={projects} members={members} onUpdate={onUpdate} onDelete={onDelete} onClose={onClose} canEditDependencies />);
  return { onUpdate, onDelete, onClose, dialog: screen.getByRole('dialog', { name: org.t('taskModal.editAria', { name: task.name }) }) };
};

const property = (dialog: HTMLElement, label: string) => within(dialog).getByRole('button', { name: new RegExp(`^${label}`) });
const save = (dialog: HTMLElement) => within(dialog).queryByRole('button', { name: org.t('taskModal.save') });

describe('TeamTaskModal, une tâche existante', () => {
  it('au repos : ni onglet, ni liste native, ni bouton d’enregistrement', () => {
    const { dialog } = openTask(taskOf('ttask-2'));
    expect(within(dialog).queryByRole('tab')).toBeNull();
    expect(dialog.querySelector('select')).toBeNull();
    expect(save(dialog)).toBeNull();
    expect(within(dialog).getByText(org.t('popups.task.saved'))).toBeTruthy();
  });

  it('change le statut sur place, puis l’écrit avec « Sauvegarder »', async () => {
    const { dialog, onUpdate, onClose } = openTask(taskOf('ttask-2'));
    const status = property(dialog, org.t('popups.task.status'));
    fireEvent.click(status);
    expect(status.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(within(within(dialog).getByRole('group', { name: org.t('popups.task.status') })).getByRole('button', { name: org.t('projects.statusReview') }));

    // Replié, focus rendu à la valeur, et rien n'est encore écrit.
    expect(status.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(status);
    expect(onUpdate).not.toHaveBeenCalled();
    expect(within(dialog).queryByText(org.t('popups.task.saved'))).toBeNull();

    fireEvent.click(save(dialog)!);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenCalledWith('ttask-2', expect.objectContaining({ status: 'review' }));
  });

  it('n’envoie que le champ modifié : ce qu’un collègue a changé entre-temps reste', async () => {
    const { dialog, onUpdate, onClose } = openTask(taskOf('ttask-2'));
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Header, version 2' } });
    fireEvent.click(save(dialog)!);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onUpdate).toHaveBeenCalledWith('ttask-2', { name: 'Header, version 2' });
  });

  it('le rond termine, et rend le statut d’avant quand on le touche à nouveau', () => {
    const { dialog } = openTask(taskOf('ttask-2'));
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('projects.markComplete') }));
    expect(save(dialog)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('projects.markIncomplete') }));
    expect(save(dialog)).toBeNull();
  });

  it('Échap avec une modification : demande avant de la perdre', () => {
    const { dialog, onClose } = openTask(taskOf('ttask-2'));
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Header, version 2' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Abandonner' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('l’ouvrir lit sa notification, sauf quand c’est le guide qui l’ouvre', async () => {
    const unread = () => readDemoNotifications().filter((n) => n.taskId === 'ttask-8' && n.readAt === null).length;
    expect(unread()).toBe(1);
    setGuideDemoActive(true);
    openTask(taskOf('ttask-8'));
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    setGuideDemoActive(false);
    expect(unread()).toBe(1);
    cleanup();
    // Témoin : une ouverture à la main, elle, la marque lue.
    openTask(taskOf('ttask-8'));
    await waitFor(() => expect(unread()).toBe(0));
  });

  it('Échap replie d’abord le choix ouvert, puis ferme', () => {
    const { dialog, onClose } = openTask(taskOf('ttask-2'));
    const priority = property(dialog, org.t('taskModal.priority'));
    fireEvent.click(priority);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(priority.getAttribute('aria-expanded')).toBe('false');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('la tâche attendue s’ouvre par-dessus, sans perdre la saisie en cours', async () => {
    const { dialog, onClose } = openTask(taskOf('ttask-2'));
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Header, version 2' } });
    fireEvent.click(await within(dialog).findByRole('button', { name: taskOf('ttask-1').name }));
    const awaited = screen.getByRole('dialog', { name: org.t('taskModal.editAria', { name: taskOf('ttask-1').name }) });

    fireEvent.click(within(awaited).getByRole('button', { name: org.t('taskModal.closeForm') }));
    expect(awaited.isConnected).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    expect((within(dialog).getByLabelText(org.t('taskModal.name')) as HTMLTextAreaElement).value).toBe('Header, version 2');
  });

  it('« Plus de détails » garde durée, listes, validation et dépendances', async () => {
    const { dialog } = openTask(taskOf('ttask-2'));
    fireEvent.click(within(dialog).getByRole('button', { name: new RegExp(`^${org.t('popups.task.moreDetails')}`) }));
    expect(await within(dialog).findByLabelText(org.t('taskModal.estimatedTime'))).toBeTruthy();
    expect(within(dialog).getByRole('checkbox', { name: org.t('taskModal.validation.required') })).toBeTruthy();
    expect(within(await within(dialog).findByRole('region', { name: org.t('projects.blockedBy') })).getByRole('button', { name: org.t('projects.addBlocker') })).toBeTruthy();
  });

  it('sans le droit de modifier : tout se lit, rien ne s’édite', async () => {
    session.userId = MEMBER_ID;
    await denyPermissions(MEMBER_ID, ['task.editAny']);
    const task = tasks.find((x) => x.createdBy !== MEMBER_ID && !x.assigneeIds.includes(MEMBER_ID)) as TeamTask;
    const { dialog } = openTask(task);

    expect(await within(dialog).findByRole('note')).toBeTruthy();
    expect(within(dialog).getByRole('heading', { name: task.name })).toBeTruthy();
    expect(within(dialog).getByText(org.t('taskModal.priority'), { exact: false })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: new RegExp(`^${org.t('taskModal.priority')}`) })).toBeNull();
    expect(within(dialog).queryByLabelText(org.t('taskModal.name'))).toBeNull();
    expect(within(dialog).queryByText(org.t('popups.task.saved'))).toBeNull();
    expect(save(dialog)).toBeNull();
  });
});

describe('TeamTaskModal, une création', () => {
  const openCreation = () => {
    const onCreate = vi.fn().mockImplementation(async (input) => new LocalStorageTeamProjectsRepository().createTask(ORG, input));
    const onClose = vi.fn();
    renderApp(<TeamTaskModal isCreating projects={projects} members={members} onCreate={onCreate} onClose={onClose} canEditDependencies />);
    return { onCreate, onClose, dialog: screen.getByRole('dialog', { name: org.t('taskModal.newAria') }) };
  };

  it('sans projet : dit pourquoi et déplie le choix ; ensuite crée', async () => {
    const { dialog, onCreate, onClose } = openCreation();
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Nouvelle' } });
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('taskModal.create') }));
    expect(within(dialog).getByRole('alert').textContent).toContain(org.t('taskModal.projectRequired'));
    expect(onCreate).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole('button', { name: projects[0].name }));
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('taskModal.create') }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ name: 'Nouvelle', projectId: projects[0].id }));
  });

  it('formulaire vide : se ferme sans question ; nom tapé : demande', () => {
    const { dialog, onClose } = openCreation();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Nouvelle' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Abandonner' })).toBeTruthy();
  });

  it('« @ » propose les membres dès la création', async () => {
    const { dialog } = openCreation();
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('popups.task.moreDetails') }));
    const box = await within(dialog).findByLabelText(org.t('comments.placeholder')) as HTMLTextAreaElement;
    fireEvent.change(box, { target: { value: '@Mar', selectionStart: 4 } });
    fireEvent.click(within(dialog).getByRole('option', { name: /Marie Dupont/ }));
    expect(box.value).toBe('@Marie Dupont ');
  });

  it('« Créer » publie aussi le commentaire écrit', async () => {
    const { dialog, onCreate, onClose } = openCreation();
    fireEvent.change(within(dialog).getByLabelText(org.t('taskModal.name')), { target: { value: 'Avec commentaire' } });
    fireEvent.click(property(dialog, org.t('taskModal.project').replace(/\W+$/, '')));
    fireEvent.click(within(dialog).getByRole('button', { name: projects[0].name }));
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('popups.task.moreDetails') }));
    fireEvent.change(await within(dialog).findByLabelText(org.t('comments.placeholder')), { target: { value: 'Bonjour' } });
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('taskModal.create') }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onCreate).toHaveBeenCalledTimes(1);
    const created = await onCreate.mock.results[0].value as TeamTask;
    const comments = await new LocalStorageTeamProjectsRepository().getComments(created.id);
    expect(comments.map((c) => c.body)).toEqual(['Bonjour']);
  });

  it('un clic ailleurs replie la liste des responsables et garde les choix, sans fermer la fiche', () => {
    const { dialog, onClose } = openCreation();
    const assignees = property(dialog, org.t('popups.task.assignee'));
    fireEvent.click(assignees);
    const boxes = within(within(dialog).getByRole('group', { name: org.t('taskModal.assignTask') })).getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed'));
    fireEvent.click(boxes[0]);
    fireEvent.click(boxes[1]);
    expect(assignees.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(dialog.parentElement!);
    expect(assignees.getAttribute('aria-expanded')).toBe('false');
    expect(assignees.textContent).toContain('+1');
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(assignees);
    fireEvent.click(within(dialog).getByLabelText(org.t('taskModal.name')));
    expect(assignees.getAttribute('aria-expanded')).toBe('false');
  });

  const nextTick = () => act(() => new Promise((done) => { setTimeout(done, 0); }));
  /** Le voile de la pop-up du dessus. Radix écoute au tour qui suit l'ouverture, et ferme à celui qui suit le clic. */
  const clickOutside = async () => {
    await nextTick();
    const veil = [...document.querySelectorAll('[data-slot="dialog-overlay"]')].pop() as HTMLElement;
    fireEvent.pointerDown(veil, { button: 0, pointerType: 'mouse' });
    fireEvent.click(veil);
    await nextTick();
  };

  it('l’échéance et les dépendances s’ouvrent dans leur pop-up ; un clic dehors ramène à la fiche', async () => {
    const { dialog, onClose } = openCreation();
    expect(within(dialog).getByText(org.t('taskModal.chooseProject'))).toBeTruthy();
    fireEvent.click(property(dialog, org.t('taskModal.deadline')));
    const calendar = screen.getByRole('dialog', { name: org.t('taskModal.deadline') });
    expect(dialog.contains(calendar)).toBe(false);
    await clickOutside();
    expect(calendar.isConnected).toBe(false);
    expect(dialog.isConnected).toBe(true);

    fireEvent.click(property(dialog, org.t('taskModal.project').replace(/\W+$/, '')));
    fireEvent.click(within(dialog).getByRole('button', { name: projects[0].name }));
    fireEvent.click(within(dialog).getByRole('button', { name: org.t('popups.task.moreDetails') }));
    const line = await within(dialog).findByRole('region', { name: org.t('projects.blockedBy') });
    fireEvent.click(within(line).getByRole('button', { name: org.t('projects.addBlocker') }));
    const picker = screen.getByRole('dialog', { name: org.t('projects.blockedBy') });
    const open = tasks.find((x) => x.projectId === projects[0].id && !x.completed) as TeamTask;
    fireEvent.click(await within(picker).findByRole('button', { name: open.name }));
    await clickOutside();
    expect(picker.isConnected).toBe(false);
    expect(dialog.isConnected).toBe(true);
    expect(within(line).getByText(open.name)).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
  });
});
