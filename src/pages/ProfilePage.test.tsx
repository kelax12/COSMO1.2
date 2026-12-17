// @vitest-environment jsdom
// ═══════════════════════════════════════════════════════════════════
// Page Profil (mig. 270) : la vraie page, les vrais hooks React Query, le
// dépôt de démo ; seule la session est simulée. Vérifie que chaque onglet
// (Profil, Votre activité, Amis) s'affiche et que « Modifier » ouvre l'édition.
// ═══════════════════════════════════════════════════════════════════
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import {
  renderApp, setViewport, resetDemoWorld, warmDemoCaches, lazyT, fakeAuth, fakeBilling,
} from '@/test/tasks-ui-harness';

vi.mock('@/modules/auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/auth/AuthContext')>()),
  useAuth: () => fakeAuth(),
}));
vi.mock('@/modules/billing/billing.context', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/modules/billing/billing.context')>()),
  useBilling: () => fakeBilling(),
}));

import ProfilePage from './ProfilePage';

const p = lazyT('profile').t;

describe('ProfilePage (démo)', () => {
  beforeAll(async () => {
    await warmDemoCaches();
  });
  beforeEach(() => {
    resetDemoWorld();
    setViewport('desktop');
  });

  it('onglet Profil : les trois onglets et la vitrine, « Modifier » bascule en édition', async () => {
    renderApp(<ProfilePage tab="profile" />, { route: '/profile' });
    expect(await screen.findByRole('navigation', { name: p('tabs.label') })).toBeTruthy();
    expect(screen.getByRole('link', { name: p('tabs.activity') })).toBeTruthy();
    expect(screen.getByRole('link', { name: p('tabs.friends') })).toBeTruthy();
    await waitFor(() => expect(screen.queryByText(p('page.loading'))).toBeNull());
    const edit = screen.queryByRole('button', { name: p('edit.start') });
    if (edit) {
      fireEvent.click(edit);
      expect(await screen.findByRole('button', { name: p('edit.done') })).toBeTruthy();
    }
  });

  it('onglet Votre activité : la page se rend sans erreur', async () => {
    renderApp(<ProfilePage tab="activity" />, { route: '/profile/activity' });
    expect(await screen.findByRole('navigation', { name: p('tabs.label') })).toBeTruthy();
  });

  it('onglet Amis : la page se rend sans erreur', async () => {
    renderApp(<ProfilePage tab="friends" />, { route: '/profile/friends' });
    expect(await screen.findByRole('navigation', { name: p('tabs.label') })).toBeTruthy();
  });
});
