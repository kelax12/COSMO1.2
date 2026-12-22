// @vitest-environment jsdom
// Le nombre de la boîte : sur l'avatar, ou à côté du nom dans la barre
// d'entreprise dépliée (`row`).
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

  it.each([[true], [false]])('barre d’entreprise (dépliée : %s) : le nombre, une seule fois', (showLabel) => {
    render(<MemoryRouter><AccountMenu showLabel={showLabel} row /></MemoryRouter>);
    expect(screen.getAllByText('9')).toHaveLength(1);
  });
});
