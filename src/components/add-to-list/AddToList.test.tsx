// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react';
import { installMatchMedia } from '@/test/match-media';
import DesktopAddToList from './DesktopAddToList';
import MobileAddToList from './MobileAddToList';

const add = vi.fn();
const remove = vi.fn();
const create = vi.fn();
const update = vi.fn();
const deleteList = vi.fn();

const state = vi.hoisted(() => ({
  lists: [] as unknown[],
  loading: false,
  tasks: [
    { id: 't1', completed: false },
    { id: 't2', completed: false },
    { id: 't3', completed: true },
  ],
}));

vi.mock('@/modules/lists', () => ({
  useLists: () => ({ data: state.lists, isLoading: state.loading }),
  useAddTaskToList: () => ({ mutate: add }),
  useRemoveTaskFromList: () => ({ mutate: remove }),
  useCreateList: () => ({ mutate: create }),
  useUpdateList: () => ({ mutate: update }),
  useDeleteListWithUndo: () => ({ deleteList }),
}));
vi.mock('@/modules/tasks', () => ({ useTasks: () => ({ data: state.tasks }) }));
vi.mock('@/components/CustomColorSwatch', () => ({ default: () => null }));

const manual = (id: string, name: string, taskIds: string[], color = 'blue') => ({
  id,
  name,
  color,
  taskIds,
  type: 'manual',
});

beforeEach(() => {
  installMatchMedia();
  [add, remove, create, update, deleteList].forEach((m) => m.mockReset());
  state.loading = false;
  state.lists = [
    manual('l1', 'Courses', ['t1', 't3', 'fantome']),
    manual('l2', 'Travail', []),
    { id: 's1', name: 'Urgent', color: 'red', taskIds: ['t2'], type: 'smart' },
  ];
});

describe('DesktopAddToList', () => {
  it('rien fermee ; ouverte : compte les taches ACTIVES seulement', () => {
    const { rerender } = render(<DesktopAddToList isOpen={false} onClose={vi.fn()} taskId="t1" />);
    expect(screen.queryByRole('dialog')).toBeNull();
    rerender(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    expect(screen.getByRole('dialog', { name: 'Ajouter à une liste' })).toBeTruthy();
    expect(screen.getByText('2 listes manuelles')).toBeTruthy();
    // Courses : t1 active, t3 terminee, « fantome » supprimee -> 1 tache
    expect(screen.getAllByText('1 tâche').length).toBe(2); // Courses + Urgent
    expect(screen.getByText('0 tâches')).toBeTruthy();
    expect(screen.getByText('Auto')).toBeTruthy();
  });

  it('un clic sur une liste ajoute la tache, ou la retire si elle y est ; les listes auto sont inertes', () => {
    render(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByText('Travail'));
    expect(add).toHaveBeenCalledWith({ taskId: 't1', listId: 'l2' });
    fireEvent.click(screen.getByText('Courses'));
    expect(remove).toHaveBeenCalledWith({ taskId: 't1', listId: 'l1' });
    fireEvent.click(screen.getByText('Urgent'));
    expect(add).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('cree une liste : le bouton Creer est desactive sans nom, Entree valide', async () => {
    render(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: /Nouvelle liste/ }));
    const input = await screen.findByPlaceholderText('Nom de la liste');
    expect((screen.getByRole('button', { name: 'Créer' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(input, { target: { value: '  Maison ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Couleur Vert' }));
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(create).toHaveBeenCalledWith({ name: 'Maison', color: 'green', type: 'manual' });
    await waitFor(() => expect(screen.queryByPlaceholderText('Nom de la liste')).toBeNull());
  });

  it('modifie une liste puis annule une autre edition', () => {
    render(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Modifier Courses' }));
    const input = screen.getByDisplayValue('Courses');
    fireEvent.change(input, { target: { value: 'Epicerie' } });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(update).toHaveBeenCalledWith({ id: 'l1', updates: { name: 'Epicerie', color: 'blue' } });
    fireEvent.click(screen.getByRole('button', { name: 'Modifier Travail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(screen.queryByDisplayValue('Travail')).toBeNull();
  });

  it('suppression : confirmation obligatoire, « Non » annule, « Supprimer » delegue au retour arriere', () => {
    render(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Travail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Non' }));
    expect(deleteList).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Travail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(deleteList).toHaveBeenCalledTimes(1);
    expect(deleteList.mock.calls[0][0]).toMatchObject({ id: 'l2' });
  });

  it('Echap, Terminer et la croix ferment', () => {
    const onClose = vi.fn();
    render(<DesktopAddToList isOpen onClose={onClose} taskId="t1" />);
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Terminer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('compte vide : message d\'etat vide, sauf pendant le chargement', () => {
    state.lists = [];
    const { rerender } = render(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    expect(screen.getByText('Aucune liste pour l\'instant')).toBeTruthy();
    state.loading = true;
    rerender(<DesktopAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    expect(screen.queryByText('Aucune liste pour l\'instant')).toBeNull();
  });
});

describe('MobileAddToList', () => {
  it('affiche les listes manuelles seulement et bascule l\'appartenance au toucher', () => {
    render(<MobileAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    expect(screen.getByRole('dialog', { name: 'Listes' })).toBeTruthy();
    expect(screen.queryByText('Urgent')).toBeNull();
    fireEvent.click(screen.getByText('Travail'));
    expect(add).toHaveBeenCalledWith({ taskId: 't1', listId: 'l2' });
    fireEvent.click(screen.getByText('Courses'));
    expect(remove).toHaveBeenCalledWith({ taskId: 't1', listId: 'l1' });
  });

  it('brouillon : couleur cyclique, nom requis, Entree cree', () => {
    render(<MobileAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle liste' }));
    const input = screen.getByPlaceholderText('Nom de la liste…');
    expect(screen.getByRole('button', { name: 'Annuler' })).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(create).not.toHaveBeenCalled();
    fireEvent.change(input, { target: { value: 'Sport' } });
    fireEvent.click(screen.getByRole('button', { name: 'Changer la couleur' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    expect(create).toHaveBeenCalledWith({ name: 'Sport', color: 'red', type: 'manual' });
  });

  it('Echap escalade : brouillon, puis mode edition, puis fermeture', () => {
    const onClose = vi.fn();
    render(<MobileAddToList isOpen onClose={onClose} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle liste' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByPlaceholderText('Nom de la liste…')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: "Mode édition" }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('mode edition : renommer au blur, changer la couleur, supprimer avec confirmation', () => {
    render(<MobileAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mode édition' }));
    // clic en mode edition : aucune bascule
    const input = screen.getByDisplayValue('Courses');
    fireEvent.change(input, { target: { value: 'Epicerie' } });
    fireEvent.blur(input);
    expect(update).toHaveBeenCalledWith({ id: 'l1', updates: { name: 'Epicerie', color: 'blue' } });

    fireEvent.click(screen.getAllByRole('button', { name: 'Changer la couleur' })[0]);
    expect(update).toHaveBeenLastCalledWith({ id: 'l1', updates: { name: 'Courses', color: 'red' } });

    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Travail' }));
    const row = screen.getByText('Non').parentElement as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Non' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer Travail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(deleteList.mock.calls[0][0]).toMatchObject({ id: 'l2' });
    expect(add).not.toHaveBeenCalled();
  });

  it('aucune liste manuelle : message vide', () => {
    state.lists = [];
    render(<MobileAddToList isOpen onClose={vi.fn()} taskId="t1" />);
    expect(screen.getByText("Aucune liste pour l'instant")).toBeTruthy();
  });
});
