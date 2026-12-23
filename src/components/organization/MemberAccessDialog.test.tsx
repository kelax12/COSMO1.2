// @vitest-environment jsdom
// Fin d'accès : la date affichée et réécrite est celle du fuseau de la personne.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, MEMBER_ID } from '@/test/org-ui-harness';
import { LocalStorageOrgGovernanceRepository } from '@/modules/organizations/governance.local.repository';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import MemberAccessDialog from './MemberAccessDialog';

const t = lazyT('orgAdmin');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

describe('MemberAccessDialog', () => {
  it.each([
    // Le 15 à 23:59:59, heure locale : déjà le 16 en UTC à New York.
    ['America/New_York', '2027-01-16T04:59:59.000Z', '2027-01-16T04:59:59.000Z'],
    // Le 15 à 00:30 à Paris : encore le 14 en UTC.
    ['Europe/Paris', '2027-01-14T23:30:00.000Z', '2027-01-15T22:59:59.000Z'],
  ])('enregistrer sans toucher à la date ne la décale pas (%s)', async (zone, stored, expected) => {
    vi.stubEnv('TZ', zone);
    const save = vi.spyOn(LocalStorageOrgGovernanceRepository.prototype, 'setMemberAccess').mockResolvedValue();
    const member = (await demoMembers()).find((m) => m.userId === MEMBER_ID)!;
    renderApp(<MemberAccessDialog orgId={ORG_ID} member={{ ...member, accessExpiresAt: stored }} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole('button', { name: t.t('lifecycle.accessSave') }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0][3]).toBe(expected);
  });
});
