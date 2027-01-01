// @vitest-environment jsdom
// La ligne disparaît dès la suppression : « Annuler » doit s'afficher quand même.
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Habit } from '@/modules/habits';

const h = vi.hoisted(() => ({ remove: vi.fn(), restore: vi.fn(), undo: vi.fn() }));
vi.mock('@/lib/undo-toast', () => ({ showUndoToast: h.undo }));
vi.mock('@/modules/habits', () => ({
  useDeleteHabit: () => ({ mutateAsync: h.remove }),
  useRestoreHabit: () => ({ mutate: h.restore }),
}));

import { useHabitDeletion } from './use-habit-deletion';

const habit = { id: 'h1', name: 'Lecture' } as Habit;
const Row = () => {
  const { askDelete, dialog } = useHabitDeletion(habit);
  return <><button type="button" onClick={askDelete}>ouvrir</button>{dialog}</>;
};
const List = () => {
  const [shown, setShown] = useState(true);
  h.remove.mockImplementation(async () => { setShown(false); });
  return shown ? <Row /> : null;
};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('useHabitDeletion', () => {
  it('demande confirmation ; Échap ferme sans supprimer', async () => {
    render(<List />);
    fireEvent.click(screen.getByText('ouvrir'));
    const dialog = screen.getByRole('alertdialog', { name: "Supprimer l'habitude ?" });
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(h.remove).not.toHaveBeenCalled();
  });

  it('propose « Annuler » après la disparition de la ligne, et rend l’habitude', async () => {
    render(<List />);
    fireEvent.click(screen.getByText('ouvrir'));
    fireEvent.click(screen.getByRole('button', { name: 'Supprimer' }));
    await waitFor(() => expect(h.undo).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('ouvrir')).toBeNull();
    h.undo.mock.calls[0]![1]();
    expect(h.restore).toHaveBeenCalledWith(habit);
  });
});
