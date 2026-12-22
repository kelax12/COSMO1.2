// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import type { OrgMember } from '@/modules/organizations';
import OrgWelcomeGate from './OrgWelcomeGate';

vi.mock('./OrgWelcomeVideo', () => ({
  default: ({ onClose }: { onClose: () => void }) => (
    <div role="dialog" aria-label="video">
      <button type="button" onClick={onClose}>fermer</button>
    </div>
  ),
}));

const members = [{ userId: 'u1', joinedAt: '2026-12-01T00:00:00Z' }] as OrgMember[];
const gate = (isDemo: boolean) =>
  render(
    <OrgWelcomeGate
      orgId="o1" orgName="Nova" userId="u1" members={members} isDemo={isDemo}
      arrivedBare hasEntityParam={false} onOverview
    />,
  );
const LINK = { name: 'Voir la vidéo de présentation' };

describe('OrgWelcomeGate', () => {
  beforeEach(() => localStorage.clear());
  afterEach(cleanup);

  it('démo : rien ne s’ouvre seul, le lien lance la vidéo', async () => {
    gate(true);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', LINK));
    expect(await screen.findByRole('dialog')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'fermer' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('entreprise réelle : la vidéo s’ouvre seule au premier passage, sans lien', async () => {
    gate(false);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    expect(screen.queryByRole('button', LINK)).toBeNull();
  });
});
