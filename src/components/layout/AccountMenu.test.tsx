// @vitest-environment jsdom
// La pastille de l'avatar compte la boîte, amis et partages perso compris :
// elle ne suit pas dans la barre d'entreprise (`row`).
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';

vi.mock('../inbox/useInboxItems', () => ({ useInboxPendingCount: () => 9 }));
vi.mock('@/modules/friends', () => ({ usePendingRequestCount: () => 0 }));
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ user: { name: 'Ana' }, isDemo: true }) }));
vi.mock('@/components/UserAvatar', () => ({ default: () => null }));

const { default: AccountMenu } = await import('./AccountMenu');

describe('AccountMenu — pastille de l’avatar', () => {
  beforeAll(async () => { await ensureNamespaces(['common'], 'fr'); });

  it('monde perso : le nombre de la boîte', () => {
    render(<MemoryRouter><AccountMenu showLabel={false} /></MemoryRouter>);
    expect(screen.getByText('9')).toBeTruthy();
  });

  it('barre d’entreprise : aucune pastille', () => {
    render(<MemoryRouter><AccountMenu showLabel row /></MemoryRouter>);
    expect(screen.queryByText('9')).toBeNull();
    expect(screen.getByRole('button').textContent).not.toMatch(/9/);
  });
});
