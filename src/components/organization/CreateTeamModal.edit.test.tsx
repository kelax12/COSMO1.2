// @vitest-environment jsdom
// « Modifier l'équipe » compare la saisie à ce que le formulaire a MONTRÉ. Les
// appartenances qui arrivent ou changent ensuite ne sont pas des retraits.
import { describe, it, expect, beforeAll, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ensureNamespaces } from '@/i18n/catalog';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam, OrgTeamMember } from '@/modules/org-teams';

const repo = { updateTeam: vi.fn(), addTeamMember: vi.fn(), removeTeamMember: vi.fn(), setTeamLead: vi.fn() };
vi.mock('@/lib/repository.factory', () => ({ getOrgTeamsRepository: () => repo }));

import { EditTeamModal } from './CreateTeamModal';

const members = ['ann', 'bob', 'zoe'].map((userId) => ({ orgId: 'o', userId, displayName: userId, role: 'member' }) as unknown as OrgMember);
const team = { id: 't1', orgId: 'o', name: 'Produit', color: '#6366f1', description: null, createdBy: 'ann', createdAt: '' } as OrgTeam;
const membership = (userId: string): OrgTeamMember => ({ teamId: 't1', orgId: 'o', userId, isLead: false });

describe('EditTeamModal', () => {
  beforeAll(async () => { await ensureNamespaces(['org', 'orgAdmin'], 'fr'); });

  it('qui gère la fiche se voit proposer tout membre, sans être administrateur', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <EditTeamModal orgId="o" team={team} members={members} memberships={[membership('ann')]} currentUserId="ann" onClose={() => {}} />
      </QueryClientProvider>,
    );
    expect(screen.getAllByText(/zoe/).length).toBeGreaterThan(0);
  });

  it("un membre arrivé après l'ouverture n'est pas retiré à l'enregistrement", async () => {
    Object.values(repo).forEach((fn) => fn.mockReset().mockResolvedValue(undefined));
    const onClose = vi.fn();
    const client = new QueryClient();
    const ui = (rows: OrgTeamMember[]) => (
      <QueryClientProvider client={client}>
        <EditTeamModal orgId="o" team={team} members={members} memberships={rows} currentUserId="ann" onClose={onClose} />
      </QueryClientProvider>
    );
    const { rerender } = render(ui([membership('ann')]));
    rerender(ui([membership('ann'), membership('bob')]));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(repo.updateTeam).toHaveBeenCalled();
    expect(repo.removeTeamMember).not.toHaveBeenCalled();
  });
});
