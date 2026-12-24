// @vitest-environment jsdom
// Un carnet d'amis illisible n'est pas un carnet vide : ni « aucun ami » sur le
// profil, ni « ajoute d'abord un ami » au moment de partager une liste.
import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { ensureNamespaces } from '@/i18n/catalog';
import { translator } from '@/i18n/useT';
import type { TaskList } from '@/modules/lists';

const { refetch, mutation } = vi.hoisted(() => ({ refetch: vi.fn(), mutation: () => ({ mutate: vi.fn(), isPending: false }) }));
vi.mock('@/modules/friends', () => ({
  useFriends: () => ({ data: undefined, isLoading: false, isLoadingError: true, refetch }),
  useSentFriendRequests: () => ({ data: [] }),
  useAcceptFriendRequest: mutation,
  useRejectFriendRequest: mutation,
  useCancelFriendRequest: mutation,
  useShareList: mutation,
}));
vi.mock('@/components/inbox/useInboxItems', () => ({ useInboxItems: () => ({ incomingRequests: [] }) }));
vi.mock('@/components/friends/AddFriendForm', () => ({ default: () => null }));

import FriendsTab from './FriendsTab';
import ShareListSheet from '@/components/ShareListSheet';

beforeAll(async () => { await ensureNamespaces(['profile', 'tasks'], 'fr'); });
beforeEach(() => refetch.mockReset());

describe('amis, lecture en échec', () => {
  it('le profil dit l’échec et propose de réessayer', () => {
    render(<MemoryRouter><FriendsTab /></MemoryRouter>);
    expect(screen.queryByText(translator('profile').t('friends.empty'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: translator('profile').t('friends.retry') }));
    expect(refetch).toHaveBeenCalled();
  });

  it('le partage d’une liste aussi', () => {
    render(<ShareListSheet list={{ id: 'l', name: 'Courses', color: 'blue', taskIds: [] } as unknown as TaskList} tasks={[]} onClose={() => {}} />);
    expect(screen.queryByText(translator('tasks').t('shareList.noFriendYet'))).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: translator('tasks').t('error.retry') }));
    expect(refetch).toHaveBeenCalled();
  });
});
