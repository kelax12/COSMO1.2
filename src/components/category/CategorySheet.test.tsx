// @vitest-environment jsdom
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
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

  it('en filtre : pas de création, un accès à la gestion', () => {
    const onManage = vi.fn();
    setup({ onManage, emptyLabel: 'Toutes les catégories' });
    expect(screen.queryByRole('button', { name: 'Nouvelle catégorie' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Gérer les catégories' }));
    expect(onManage).toHaveBeenCalledOnce();
  });
});
