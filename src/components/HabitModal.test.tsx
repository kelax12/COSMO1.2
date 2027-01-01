// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { installMatchMedia } from '@/test/match-media';
import type { Habit } from '@/modules/habits';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import HabitModal from './HabitModal';

const createMutate = vi.fn();
const updateMutate = vi.fn();
let mobile = false;
let pending = false;

vi.mock('@/lib/hooks/use-mobile', () => ({ useIsMobile: () => mobile }));
// Références STABLES : l'effet d'ouverture dépend de `categories` et `favoriteColors`.
const stable = vi.hoisted(() => ({
  favorites: { favoriteColors: ['#10B981'] },
  categories: {
    data: [
      { id: 'c1', name: 'Sante', color: '#EF4444' },
      { id: 'c2', name: 'Travail', color: '#3B82F6' },
    ],
  },
}));
vi.mock('@/modules/ui-states', () => ({ useFavoriteColors: () => stable.favorites }));
vi.mock('@/modules/categories', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/categories')>()),
  useCategories: () => stable.categories,
  useCreateCategory: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock('@/modules/habits', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/habits')>()),
  useCreateHabit: () => ({ mutate: createMutate, isPending: pending }),
  useUpdateHabit: () => ({ mutate: updateMutate, isPending: pending }),
  // Tâche créée par l'habitude (option décochée) : hors du sujet de ces tests.
  useHabitAutoTask: () => ({ checked: false, setChecked: () => {}, withDirty: (d: boolean) => d, savedCategory: null, save: () => {} }),
}));
vi.mock('./ColorSettingsModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div role="dialog" aria-label="reglages couleurs" /> : null),
}));

const habit = {
  id: 'h1',
  name: 'Lecture',
  frequency: 'daily',
  estimatedTime: 20,
  color: '#3B82F6',
  icon: 'book',
  completions: {},
  createdAt: new Date().toISOString(),
} as unknown as Habit;

/** Feuille mobile : la ligne « Catégorie » ouvre `CategorySheet`, on y touche un bloc. */
const pickCategory = (name: string) => {
  fireEvent.click(screen.getByRole('button', { name: /^Catégorie/ }));
  fireEvent.click(screen.getByRole('button', { name }));
};

beforeEach(() => {
  installMatchMedia();
  createMutate.mockReset();
  updateMutate.mockReset();
  mobile = false;
  pending = false;
});

describe('HabitModal, relecture pendant la saisie', () => {
  it('garde le nom tapé quand les catégories sont relues', () => {
    const { rerender } = render(<HabitModal isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByPlaceholderText("Nom de l'habitude"), { target: { value: 'Marcher' } });
    const before = stable.categories;
    stable.categories = { ...before, data: [...before.data] };
    rerender(<HabitModal isOpen onClose={vi.fn()} />);
    stable.categories = before;
    expect((screen.getByPlaceholderText("Nom de l'habitude") as HTMLInputElement).value).toBe('Marcher');
  });
});

describe('HabitModal bureau', () => {
  it('ne rend rien fermee', () => {
    render(<HabitModal isOpen={false} onClose={vi.fn()} />);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('nom vide : la soumission est refusee, rien n\'est cree', () => {
    render(<HabitModal isOpen onClose={vi.fn()} />);
    expect(screen.getByRole('dialog', { name: /Créer l'habitude/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Créer l'habitude/ }));
    expect(createMutate).not.toHaveBeenCalled();
  });

  it('cree une habitude avec nom, duree et categorie choisie, puis ferme au succes', () => {
    createMutate.mockImplementation((_input, opts) => opts.onSuccess({ id: 'h-cree' }));
    const onClose = vi.fn();
    render(<HabitModal isOpen onClose={onClose} />);
    fireEvent.change(screen.getByRole('textbox', { name: "Nom de l'habitude" }), { target: { value: 'Courir' } });
    fireEvent.change(screen.getByRole('spinbutton'), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: /^Catégorie/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Sante' }));
    fireEvent.click(screen.getByRole('button', { name: /Créer l'habitude/ }));
    expect(createMutate).toHaveBeenCalledTimes(1);
    expect(createMutate.mock.calls[0][0]).toMatchObject({
      name: 'Courir',
      estimatedTime: 45,
      color: '#EF4444',
      frequency: 'daily',
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('une soumission en cours bloque la seconde (anti double-clic)', () => {
    pending = true;
    render(<HabitModal isOpen onClose={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: "Nom de l'habitude" }), { target: { value: 'Yoga' } });
    fireEvent.click(screen.getByRole('button', { name: /Créer l'habitude/ }));
    expect(createMutate).not.toHaveBeenCalled();
  });

  it('edition : champs preremplis, enregistre via update', () => {
    render(<HabitModal isOpen onClose={vi.fn()} habit={habit} />);
    expect(screen.getByRole('dialog', { name: /Modifier l'habitude/ })).toBeTruthy();
    expect((screen.getByRole('textbox', { name: "Nom de l'habitude" }) as HTMLInputElement).value).toBe('Lecture');
    fireEvent.change(screen.getByRole('textbox', { name: "Nom de l'habitude" }), { target: { value: 'Lecture du soir' } });
    fireEvent.click(screen.getByRole('button', { name: /Sauvegarder/ }));
    expect(updateMutate).toHaveBeenCalledTimes(1);
    expect(updateMutate.mock.calls[0][0]).toMatchObject({ id: 'h1', updates: { name: 'Lecture du soir' } });
  });

  it('fermer sans modification ferme ; avec modification demande confirmation', () => {
    const onClose = vi.fn();
    render(<HabitModal isOpen onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.change(screen.getByRole('textbox', { name: "Nom de l'habitude" }), { target: { value: 'Brouillon' } });
    fireEvent.click(screen.getByRole('button', { name: 'Fermer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('dialog').length).toBeGreaterThanOrEqual(2);
  });
});

describe('HabitModal mobile', () => {
  beforeEach(() => {
    mobile = true;
  });

  it('cree une habitude depuis la feuille mobile', () => {
    createMutate.mockImplementation((_input, opts) => opts.onSuccess({ id: 'h-cree' }));
    const onClose = vi.fn();
    render(<HabitModal isOpen onClose={onClose} />);
    fireEvent.change(screen.getByPlaceholderText("Nom de l'habitude"), { target: { value: 'Marcher' } });
    fireEvent.change(screen.getByLabelText('Temps (facultatif)'), { target: { value: '01:15' } });
    pickCategory('Travail');
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    expect(createMutate.mock.calls[0][0]).toMatchObject({ name: 'Marcher', estimatedTime: 75, color: '#3B82F6' });
    expect(onClose).toHaveBeenCalled();
  });

  it('sans nom, « Créer » ne cree rien', () => {
    render(<HabitModal isOpen onClose={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Créer' }));
    expect(createMutate).not.toHaveBeenCalled();
  });

  it('« Sans catégorie » retire la couleur de la catégorie', () => {
    render(<HabitModal isOpen onClose={vi.fn()} habit={habit} />);
    expect(screen.getByRole('button', { name: /^Catégorie.*Travail/ })).toBeTruthy();
    pickCategory('Sans catégorie');
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(updateMutate.mock.calls[0][0]).toMatchObject({ updates: { color: NO_CATEGORY_COLOR } });
  });

  it('Annuler sur un brouillon passe par la confirmation', () => {
    const onClose = vi.fn();
    render(<HabitModal isOpen onClose={onClose} habit={habit} />);
    expect(screen.getByText('Modifier')).toBeTruthy();
    fireEvent.change(screen.getByPlaceholderText("Nom de l'habitude"), { target: { value: 'Autre' } });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'OK' }));
    expect(updateMutate).toHaveBeenCalledTimes(1);
  });
});
