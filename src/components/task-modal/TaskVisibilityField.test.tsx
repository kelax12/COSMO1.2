// @vitest-environment jsdom
// Le réglage suit la page Profil : masqué avec elle, de retour avec elle, sur les deux fiches.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const flag = vi.hoisted(() => ({ PROFILE_ENABLED: false }));
vi.mock('@/lib/profile-flag', () => flag);
vi.mock('@/lib/app-mode.store', () => ({ useIsDemo: () => true }));
vi.mock('@/modules/auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'moi' } }) }));
vi.mock('@/modules/profile', () => ({ useSetItemVisibility: () => ({ mutate: vi.fn() }) }));
vi.mock('@/modules/tasks', () => ({ useKnownTask: () => ({ id: 't1', visibility: null }) }));

import TaskVisibilityField from './TaskVisibilityField';

afterEach(cleanup);

describe('TaskVisibilityField', () => {
  it.each([false, true])('carte mobile %s : absent sans la page Profil, présent avec', (card) => {
    flag.PROFILE_ENABLED = false;
    const { container, unmount } = render(<TaskVisibilityField taskId="t1" card={card} />);
    expect(container.innerHTML).toBe('');
    unmount();
    flag.PROFILE_ENABLED = true;
    render(<TaskVisibilityField taskId="t1" card={card} />);
    expect(screen.getByText('Visibilité sur le profil')).toBeTruthy();
  });
});
