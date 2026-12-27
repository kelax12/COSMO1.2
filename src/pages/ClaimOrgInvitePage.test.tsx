// @vitest-environment jsdom
// Une panne ne condamne pas une invitation : seul un refus nommé par le serveur le fait.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router';
import { lazyT } from '@/test/org-ui-harness';
import { makeApiError } from '@/lib/normalizeApiError';

const claim = vi.hoisted(() => vi.fn());
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ isAuthenticated: true, isLoading: false }) }));
vi.mock('@/lib/repository.factory', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/repository.factory')>()),
  getOrganizationsRepository: () => ({ claimInviteLink: claim }),
}));

import ClaimOrgInvitePage from './ClaimOrgInvitePage';

const catalog = lazyT('org');
const org = catalog.t;
const join = () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/org-invite/00000000-0000-4000-8000-000000000001']}>
        <Routes><Route path="/org-invite/:token" element={<ClaimOrgInvitePage />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('checkbox'));
  fireEvent.click(screen.getByRole('button', { name: org('claim.join') }));
};

beforeEach(() => { claim.mockReset(); });

describe('ClaimOrgInvitePage', () => {
  it('refus nommé : lien invalide, sans « Réessayer »', async () => {
    claim.mockRejectedValue(makeApiError('invalid_link'));
    join();
    expect((await screen.findByRole('alert')).textContent).toBe(org('claim.invalid'));
    expect(screen.queryByRole('button', { name: org('claim.retry') })).toBeNull();
  });

  it('panne ou places épuisées : la vraie raison, et on peut réessayer', async () => {
    const full = makeApiError('seat_limit_reached');
    claim.mockRejectedValue(full);
    join();
    expect((await screen.findByRole('alert')).textContent).toBe(full.message);
    fireEvent.click(screen.getByRole('button', { name: org('claim.retry') }));
    expect(await screen.findByRole('button', { name: org('claim.join') })).toBeTruthy();
  });
});
