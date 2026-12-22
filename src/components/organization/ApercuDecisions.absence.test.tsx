// @vitest-environment jsdom
// « À décider » : la demande de relais, sur le vrai bloc et les dépôts de démo.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import {
  renderApp, setViewport, resetOrgWorld, warmDemoCaches, demoMembers, lazyT, session, fakeAuth, ORG_ID,
} from '@/test/org-ui-harness';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => ({
    ...fakeAuth(),
    user: { id: session.userId, name: session.userId, email: `${session.userId}@cosmo.app` },
  }),
}));

import ApercuDecisions from './ApercuDecisions';
import { resetSettledDecisions } from './apercu-decisions.hooks';

const t = lazyT('orgAdmin');

beforeAll(async () => { await warmDemoCaches(); });
beforeEach(() => {
  resetOrgWorld();
  resetSettledDecisions();
  setViewport('desktop');
});

const row = () => document.querySelector<HTMLElement>('[data-decision="absence"]');

describe('À décider : relais', () => {
  it('ouvre « Qui prend le relais ? », et la ligne part une fois la demande traitée', async () => {
    const members = await demoMembers();
    renderApp(<ApercuDecisions orgId={ORG_ID} currentUserId={session.userId} members={members} onOpenTask={() => {}} />, { route: '/entreprise' });

    await waitFor(() => expect(document.querySelectorAll('[data-decision]').length).toBeGreaterThan(0));
    const more = () => screen.queryByRole('button', { name: new RegExp(t.t('decisions.showAll', { count: 99 }).split('(')[0]) });
    if (!row() && more()) fireEvent.click(more()!);
    await waitFor(() => expect(row()).not.toBeNull());

    fireEvent.click(row()!.querySelector('button')!);
    fireEvent.click(await screen.findByRole('button', { name: t.t('lot9Absences.validate') }, { timeout: 10_000 }));

    await waitFor(() => expect(row()).toBeNull(), { timeout: 10_000 });
  }, 30_000);
});
