// @vitest-environment jsdom
// Fiche de projet : un clic dehors replie d'abord la ligne dépliée, comme Échap.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID } from '@/test/org-ui-harness';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import ProjectEditDialog from './ProjectEditDialog';

const org = lazyT('org');
const common = lazyT('common');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });

describe('ProjectEditDialog', () => {
  it('ligne dépliée : le premier clic dehors la replie, sans jeter la saisie', async () => {
    const onClose = vi.fn();
    renderApp(<ProjectEditDialog orgId={ORG_ID} members={await demoMembers()} canChangeOwner currentUserId={session.userId} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: org.t('project.newAria') });
    fireEvent.change(screen.getByLabelText(org.t('project.name')), { target: { value: 'Projet à garder' } });
    const row = dialog.querySelector<HTMLElement>('button[aria-expanded="false"]')!;
    fireEvent.click(row);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(dialog.parentElement!);
    expect(onClose).not.toHaveBeenCalled();
    expect(row.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(dialog.parentElement!);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: common.t('discard.confirm') }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
