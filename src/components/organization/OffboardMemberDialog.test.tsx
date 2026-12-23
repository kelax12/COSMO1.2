// @vitest-environment jsdom
// Départ d'un membre : jamais de retrait sans avoir montré ce qui est à transmettre.
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID, MEMBER_ID } from '@/test/org-ui-harness';
import { LocalStorageOrgGovernanceRepository } from '@/modules/organizations/governance.local.repository';
import type { OrgMember } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));

import OffboardMemberDialog from './OffboardMemberDialog';

const t = lazyT('orgAdmin');
let members: OrgMember[] = [];

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(async () => {
  resetOrgWorld();
  setViewport('desktop');
  members = await demoMembers();
});
afterEach(() => { vi.restoreAllMocks(); });

const open = () => renderApp(
  <OffboardMemberDialog orgId={ORG_ID} member={members.find((m) => m.userId === MEMBER_ID)!} members={members} onClose={() => {}} />,
);
const submit = () => screen.getByRole<HTMLButtonElement>('button', { name: t.t('lifecycle.offboardRemove') });

describe('OffboardMemberDialog', () => {
  it('bilan illisible : le dit, bloque le retrait, et se réessaie', async () => {
    const read = vi.spyOn(LocalStorageOrgGovernanceRepository.prototype, 'getDepartureImpact').mockRejectedValue(new Error('réseau'));
    open();
    const alert = await screen.findByRole('alert', {}, { timeout: 5000 });
    expect(submit().disabled).toBe(true);
    read.mockRestore();
    fireEvent.click(alert.querySelector('button')!);
    await waitFor(() => expect(submit().disabled).toBe(false));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('ne propose pas de transmettre à un membre suspendu', async () => {
    vi.spyOn(LocalStorageOrgGovernanceRepository.prototype, 'getDepartureImpact').mockResolvedValue({ tasks: 1, reports: 0, leads: 0, projects: 0, krs: 0 });
    const [suspended, active] = members.filter((m) => m.userId !== MEMBER_ID);
    members = members.map((m) => (m === suspended ? { ...m, suspendedAt: '2026-12-01T00:00:00Z' } : m));
    open();
    fireEvent.keyDown(await screen.findByLabelText(t.t('lifecycle.tasksTo')), { key: 'Enter' });
    expect((await screen.findAllByRole('menuitem', { name: new RegExp(active.displayName) })).length).toBeGreaterThan(0);
    expect(screen.queryByRole('menuitem', { name: new RegExp(suspended.displayName) })).toBeNull();
  });
});
