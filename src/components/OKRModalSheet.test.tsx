// @vitest-environment jsdom
// La fiche d'un OKR : l'échéance est un jour, et la feuille ne se ferme qu'une
// fois l'objectif enregistré.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { renderApp, setViewport, fakeAuth, lazyT } from '@/test/tasks-ui-harness';
import type { Objective } from '@/pages/okr/okr-page-logic';

vi.mock('@/modules/auth/AuthContext', async (orig) => ({
  ...(await orig<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth() }),
}));

import OKRModalSheet from './OKRModalSheet';

const okr = lazyT('okr');
const OPENED: Objective = {
  id: 'o1', title: 'Culture', description: '', category: '', progress: 20, completed: false,
  startDate: '2026-01-01', endDate: '2026-12-31',
  keyResults: [{ id: 'k1', title: 'Lire', currentValue: 2, targetValue: 10, unit: '', completed: false, estimatedTime: 0, completedAt: null, weight: 1 }],
};

beforeEach(() => setViewport('desktop'));

function open(onSubmit: (data: Omit<Objective, 'id'>, isEditing: boolean) => void | Promise<void>) {
  const onClose = vi.fn();
  renderApp(<OKRModalSheet isOpen onClose={onClose} categories={[]} editingObjective={OPENED} onSubmit={onSubmit} />, { route: '/okr' });
  const save = () => fireEvent.click(screen.getAllByRole('button', { name: okr.t('modal.save') })[0]!);
  return { onClose, save };
}

describe('OKRModalSheet', () => {
  it('enregistrer sans toucher la date rend le même jour', async () => {
    const onSubmit = vi.fn();
    const { save, onClose } = open(onSubmit);
    save();
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ startDate: '2026-01-01', endDate: '2026-12-31' });
  });

  it('écriture refusée : la feuille reste ouverte avec la saisie', async () => {
    const { save, onClose } = open(() => Promise.reject(new Error('x')));
    const title = screen.getByDisplayValue('Culture');
    fireEvent.change(title, { target: { value: 'Lecture' } });
    save();
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Lecture')).toBeTruthy();
  });

  it('deux clics pendant l écriture n envoient qu une fois', () => {
    const onSubmit = vi.fn(() => new Promise<void>(() => undefined));
    const { save } = open(onSubmit);
    save();
    save();
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
