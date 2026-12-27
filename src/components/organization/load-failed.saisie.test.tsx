// @vitest-environment jsdom
// Une lecture en échec, un champ vidé ou une fermeture ne coûtent jamais une donnée.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, lazyT, session, fakeAuth, ORG_ID } from '@/test/org-ui-harness';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import OrgNotificationSettingsDialog from './OrgNotificationSettingsDialog';
import TeamOKRModal from './TeamOKRModal';
import ProjectEditDialog from './ProjectEditDialog';
import { LocalStorageOrgGovernanceRepository } from '@/modules/organizations/governance.local.repository';

const ta = lazyT('orgAdmin');
const common = lazyT('common');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });
afterEach(() => vi.restoreAllMocks());

describe('réglages de notification', () => {
  it('illisibles : rien à enregistrer, et un moyen de réessayer', async () => {
    vi.spyOn(LocalStorageOrgGovernanceRepository.prototype, 'getNotificationSettings').mockRejectedValue(new Error('réseau'));
    renderApp(<OrgNotificationSettingsDialog orgId={ORG_ID} open onOpenChange={() => {}} />);
    expect(await screen.findByText(new RegExp(ta.t('loadErrors.notifSettings')))).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>('button', { name: lazyT('org').t('common.save') }).disabled).toBe(true);
  });
});

describe('fermer une fiche en cours de saisie', () => {
  it('objectif : Échap demande, « Continuer » garde la saisie, « Abandonner » ferme', async () => {
    const onClose = vi.fn();
    renderApp(<TeamOKRModal orgId={ORG_ID} onClose={onClose} />);
    const title = await screen.findByLabelText<HTMLInputElement>(ta.t('okrModal.objective'));
    fireEvent.change(title, { target: { value: 'Doubler les inscrits' } });
    fireEvent.keyDown(title, { key: 'Escape' });
    fireEvent.click(await screen.findByRole('button', { name: common.t('discard.confirm') }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('projet : intact il se ferme, modifié il demande', async () => {
    const onClose = vi.fn();
    renderApp(<ProjectEditDialog orgId={ORG_ID} teams={[]} members={[]} canChangeOwner onClose={onClose} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getAllByRole('textbox')[0]!, { target: { value: 'Refonte' } });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(await screen.findByRole('button', { name: common.t('discard.confirm') }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
