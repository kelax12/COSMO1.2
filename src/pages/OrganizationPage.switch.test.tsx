// @vitest-environment jsdom
// Changer d'organisation depuis l'Aperçu : rien de l'ancienne ne reste à l'écran.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { useState } from 'react';
import { act, screen } from '@testing-library/react';
import { renderApp, setViewport, resetOrgWorld, warmDemoCaches, session, fakeAuth, ORG_ID } from '@/test/org-ui-harness';
import type { MyOrganization } from '@/modules/organizations';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({ ...fakeAuth(), user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` } }),
}));
const active = vi.hoisted(() => ({ org: null as unknown, listeners: new Set<() => void>() }));
vi.mock('@/modules/organizations', async (importOriginal) => {
  const { useSyncExternalStore } = await import('react');
  return {
    ...(await importOriginal<typeof import('@/modules/organizations')>()),
    useActiveOrganization: () => ({
      activeOrg: useSyncExternalStore((l) => { active.listeners.add(l); return () => active.listeners.delete(l); }, () => active.org),
      organizations: [], setActiveOrgId: () => {}, isLoading: false, wasOrgMember: true,
    }),
  };
});
// Un écran qui garde un état local, comme l'annonce de « À décider » ou une disposition en cours d'édition.
vi.mock('@/components/organization/MyWorkTab', () => ({
  default: function Probe({ orgId }: { orgId: string }) {
    const [kept] = useState(orgId);
    return <p data-testid="kept">{kept}</p>;
  },
}));

import OrganizationPage from './OrganizationPage';
import { getOrganizationsRepository } from '@/lib/repository.factory';

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => { resetOrgWorld(); setViewport('desktop'); });

describe('OrganizationPage', () => {
  it('l’Aperçu repart de zéro quand l’organisation change', async () => {
    const mine = (await getOrganizationsRepository().getMyOrganizations()) as MyOrganization[];
    active.org = mine.find((o) => o.id === ORG_ID);
    renderApp(<OrganizationPage />, { route: '/entreprise' });
    expect((await screen.findByTestId('kept', {}, { timeout: 10_000 })).textContent).toBe(ORG_ID);
    act(() => {
      active.org = { ...(active.org as MyOrganization), id: 'org-2', name: 'Autre' };
      active.listeners.forEach((l) => l());
    });
    expect((await screen.findByTestId('kept')).textContent).toBe('org-2');
  }, 30_000);
});
