// @vitest-environment jsdom
//
// Rendu des mentions d'entreprise dans la boite perso : une ligne par mention
// non lue, avec le badge de son espace d'origine. Temoin : sans mention, aucune
// section ne s'affiche.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { OrgMention } from '@/modules/organizations';

let mentions: OrgMention[] = [];
const mutate = vi.fn();

vi.mock('@/modules/organizations', () => ({
  useMyUnreadMentions: () => mentions,
  useMarkMentionRead: () => ({ mutate, isPending: false }),
}));

import InboxOrgSections from './InboxOrgSections';

const renderSections = () =>
  render(
    <InboxOrgSections
      removalNotices={[]}
      orgInvitations={[]}
      joinRequests={[]}
      onDismissRemoval={vi.fn()}
      isDismissPending={false}
      onRespondInvitation={vi.fn()}
      isRespondInvitationPending={false}
      onRespondJoin={vi.fn()}
      isRespondJoinPending={false}
    />,
  );

const mention = (id: string, spaceName: string | null): OrgMention => ({
  notification: { id, orgId: 'o1', actorId: 'u2', kind: 'mention', taskId: 't1', readAt: null, createdAt: new Date().toISOString() },
  spaceName,
});

describe('InboxOrgSections : mentions d entreprise', () => {
  beforeEach(() => { mentions = []; mutate.mockReset(); });

  it('affiche chaque mention avec le badge de son espace d origine', async () => {
    mentions = [mention('m1', 'Acme'), mention('m2', 'Globex')];
    renderSections();
    const badges = await screen.findAllByTestId('inbox-mention-space');
    expect(badges.map((b) => b.textContent)).toEqual(['Acme', 'Globex']);
    expect(screen.getAllByTestId('inbox-mention')).toHaveLength(2);
  });

  it('espace illisible : libellé générique, jamais l identifiant', async () => {
    mentions = [mention('m1', null)];
    renderSections();
    const badge = await screen.findByTestId('inbox-mention-space');
    expect(badge.textContent).not.toBe('o1');
    expect(badge.textContent?.length).toBeGreaterThan(0);
  });

  it('témoin : aucune mention, aucune ligne', () => {
    renderSections();
    expect(screen.queryByTestId('inbox-mention')).toBeNull();
  });
});
