// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ensureNamespaces } from '@/i18n/catalog';
import CategorySheet from './CategorySheet';

const createMutate = vi.fn();
vi.mock('@/modules/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/categories')>()),
  useCreateCategory: () => ({ mutate: createMutate, isPending: false }),
}));

const categories = [
  { id: 'work', name: 'Travail', color: '#3b82f6', parentId: null, position: 0 },
  { id: 'seo', name: 'SEO', color: '#3b82f6', parentId: 'work', position: 0 },
  { id: 'links', name: 'Backlinks', color: '#3b82f6', parentId: 'seo', position: 0 },
  { id: 'home', name: 'Personnel', color: 'green', parentId: null, position: 1 },
];

function setup(props: Partial<React.ComponentProps<typeof CategorySheet>> = {}) {
  const onPick = vi.fn(); const onClose = vi.fn();
  render(<CategorySheet open categories={categories} selectedId="links" onPick={onPick} onClose={onClose} {...props} />);
  return { onPick, onClose };
}

describe('CategorySheet', () => {
  beforeAll(async () => { await ensureNamespaces(['common', 'tasks'], 'fr'); });
  beforeEach(() => { createMutate.mockReset(); });

  it('montre tout l’arbre sans rien déplier, et dit la catégorie choisie', () => {
    setup();
    for (const name of ['Travail', 'SEO', 'SEO › Backlinks', 'Personnel']) expect(screen.getByRole('button', { name })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'SEO › Backlinks' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('un parent se choisit, comme un enfant ; choisir referme', () => {
    const { onPick, onClose } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Travail' }));
    expect(onPick).toHaveBeenLastCalledWith('work');
    expect(onClose).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: 'Sans catégorie' }));
    expect(onPick).toHaveBeenLastCalledWith('');
  });

  it('prend le focus, et Échap referme sans choisir', () => {
    const { onPick, onClose } = setup();
    expect(screen.getByRole('dialog', { name: 'Catégorie' }).contains(document.activeElement)).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(onPick).not.toHaveBeenCalled();
  });

  it('crée une catégorie dans la couleur choisie, puis la choisit', () => {
    createMutate.mockImplementation((_input, options) => options.onSuccess({ id: 'new' }));
    const { onPick } = setup();
    fireEvent.click(screen.getByRole('button', { name: 'Nouvelle catégorie' }));
    expect((screen.getByRole('button', { name: 'Créer et choisir' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('Nom de la catégorie'), { target: { value: ' Sport ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Orange' }));
    fireEvent.click(screen.getByRole('button', { name: 'Créer et choisir' }));
    expect(createMutate.mock.calls[0][0]).toEqual({ name: 'Sport', color: '#f59e0b' });
    expect(onPick).toHaveBeenCalledWith('new');
  });

  it('🔴 ajoute une sous-catégorie, au niveau choisi, sans enregistrer la fiche du dessous', () => {
    createMutate.mockImplementation((_input, options) => options.onSuccess({ id: 'new' }));
    const onPick = vi.fn(); const saveParent = vi.fn((e: React.FormEvent) => e.preventDefault());
    render(<form onSubmit={saveParent}><CategorySheet open categories={categories} selectedId="" onPick={onPick} onClose={vi.fn()} /></form>);
    fireEvent.click(screen.getByRole('button', { name: 'Ajouter une sous-catégorie à Travail' }));
    fireEvent.change(screen.getByLabelText('Nom de la sous-catégorie'), { target: { value: 'Netlinking' } });
    fireEvent.click(screen.getByRole('group', { name: 'Dans' }).querySelectorAll('button')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Créer et choisir' }));
    expect(createMutate.mock.calls[0][0]).toEqual({ name: 'Netlinking', color: '#3b82f6', parentId: 'seo' });
    expect(onPick).toHaveBeenCalledWith('new');
    expect(saveParent).not.toHaveBeenCalled();
  });

  it('maintenir une catégorie y crée une sous-catégorie, sans la choisir', () => {
    vi.useFakeTimers();
    const { onPick } = setup();
    const seo = screen.getByRole('button', { name: 'SEO' });
    fireEvent.pointerDown(seo, { clientX: 10, clientY: 10 });
    act(() => { vi.advanceTimersByTime(500); });
    vi.useRealTimers();
    fireEvent.change(screen.getByLabelText('Nom de la sous-catégorie'), { target: { value: 'Technique' } });
    fireEvent.click(screen.getByRole('button', { name: 'Créer et choisir' }));
    expect(createMutate.mock.calls[0][0]).toMatchObject({ name: 'Technique', parentId: 'seo' });
    expect(onPick).not.toHaveBeenCalled();
  });

  it('un défilement commencé sur une catégorie n’ouvre rien ; Maj+F10 fait comme l’appui', () => {
    vi.useFakeTimers();
    setup();
    const root = screen.getByRole('button', { name: 'Travail' });
    fireEvent.pointerDown(root, { clientX: 10, clientY: 10 });
    fireEvent.pointerMove(root, { clientX: 10, clientY: 60 });
    act(() => { vi.advanceTimersByTime(900); });
    vi.useRealTimers();
    expect(screen.queryByLabelText('Nom de la sous-catégorie')).toBeNull();
    fireEvent.contextMenu(root);
    expect(screen.getByLabelText('Nom de la sous-catégorie')).toBeTruthy();
  });

  it('une catégorie sans enfant en accepte un', () => {
    setup();
    expect(screen.getByRole('button', { name: 'Ajouter une sous-catégorie à Personnel' })).toBeTruthy();
  });

  it('en filtre : pas de création, un accès à la gestion', () => {
    const onManage = vi.fn();
    setup({ onManage, emptyLabel: 'Toutes les catégories' });
    expect(screen.queryByRole('button', { name: 'Nouvelle catégorie' })).toBeNull();
    expect(screen.queryByRole('button', { name: /sous-catégorie/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Gérer les catégories' }));
    expect(onManage).toHaveBeenCalledOnce();
  });
});
