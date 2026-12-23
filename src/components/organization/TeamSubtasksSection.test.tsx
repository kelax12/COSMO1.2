// @vitest-environment jsdom
// Étapes d'une tâche : une étape refusée par le serveur rend son texte.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, lazyT, session, fakeAuth } from '@/test/org-ui-harness';
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import TeamSubtasksSection from './TeamSubtasksSection';

const t = lazyT('org');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });
afterEach(() => { vi.restoreAllMocks(); });

const field = () => screen.queryByRole<HTMLInputElement>('textbox', { name: t.t('taskModal.subtasksAdd') });

describe('TeamSubtasksSection', () => {
  it('étape refusée en quittant le champ : le champ revient avec le texte saisi', async () => {
    const create = vi.spyOn(LocalStorageTeamProjectsRepository.prototype, 'createSubtask').mockRejectedValue(new Error('réseau'));
    renderApp(<TeamSubtasksSection taskId="ttask-2" readOnly={false} />);
    fireEvent.click(await screen.findByRole('button', { name: t.t('taskModal.subtasksAdd') }));
    fireEvent.change(field()!, { target: { value: 'Relire le contrat' } });
    fireEvent.blur(field()!);
    await waitFor(() => expect(create).toHaveBeenCalled());
    await waitFor(() => expect(field()?.value).toBe('Relire le contrat'));
  });
});
