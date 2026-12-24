// @vitest-environment jsdom
// Un lot partiellement refusé : ce qui a échoué reste sélectionné, « Annuler »
// ne touche que ce que le geste a fait, et une suppression refusée ne laisse
// pas un projet actif dans les archives.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, lazyT, resetOrgWorld, warmDemoCaches, fakeAuth } from '@/test/org-ui-harness';
import type { TeamProject } from '@/modules/team-projects';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => fakeAuth(),
}));
const repo = { updateProject: vi.fn(), purgeArchivedProject: vi.fn() };
vi.mock('@/lib/repository.factory', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/repository.factory')>()),
  getTeamProjectsRepository: () => repo,
}));
let undo: (() => void) | null = null;
vi.mock('@/lib/undo-toast', () => ({ showUndoToast: (_: string, fn: () => void) => { undo = fn; } }));

import ProjectBulkBar from './ProjectBulkBar';

const org = lazyT('org');
const ta = lazyT('orgAdmin');
const project = (id: string) => ({ id, orgId: 'o', name: id, archivedAt: null }) as unknown as TeamProject;
const onDone = vi.fn();

beforeEach(async () => {
  await warmDemoCaches();
  resetOrgWorld();
  undo = null;
  onDone.mockReset();
  repo.updateProject.mockReset().mockResolvedValue({});
  repo.purgeArchivedProject.mockReset().mockResolvedValue(undefined);
  renderApp(<ProjectBulkBar selected={[project('a'), project('b')]} members={[]} canEdit canArchive onDone={onDone} onExit={() => {}} />);
});

describe('ProjectBulkBar', () => {
  it('archivage partiel : la sélection reste, « Annuler » ne vise que les archivés', async () => {
    repo.updateProject.mockImplementation((id: string) => (id === 'b' ? Promise.reject(new Error('refus')) : Promise.resolve({})));
    fireEvent.click(await screen.findByRole('button', { name: org.t('project.archive') }));
    await waitFor(() => expect(undo).not.toBeNull());
    expect(onDone).not.toHaveBeenCalled();
    repo.updateProject.mockClear();
    undo!();
    await waitFor(() => expect(repo.updateProject).toHaveBeenCalled());
    expect(repo.updateProject.mock.calls).toEqual([['a', { archived: false }]]);
  });

  it('suppression refusée : le projet actif sort des archives', async () => {
    repo.purgeArchivedProject.mockRejectedValue(new Error('refus'));
    fireEvent.click(await screen.findByRole('button', { name: ta.t('bulk.delete') }));
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: ta.t('bulk.deleteWord') } });
    fireEvent.click(screen.getByRole('button', { name: ta.t('projectPurge.confirm') }));
    await waitFor(() => expect(repo.updateProject).toHaveBeenCalledWith('a', { archived: false }));
    expect(onDone).not.toHaveBeenCalled();
  });
});
