// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

const readProfileAvatar = vi.hoisted(() => vi.fn());
vi.mock('@/modules/user/profile.repository', () => ({ readProfileAvatar }));

import { useOwnPhoto } from './use-own-photo';

const GOOGLE = 'https://lh3.googleusercontent.com/a/x';
const OWN = 'data:image/png;base64,AAAA';
const user = (avatar?: string) => ({ id: 'u1', name: 'A', email: 'a@x.fr', avatar });

describe('useOwnPhoto', () => {
  beforeEach(() => readProfileAvatar.mockReset());

  it('rend la photo importée quand Google a réécrit la session', async () => {
    readProfileAvatar.mockResolvedValue(OWN);
    const account = user(GOOGLE);
    const { result } = renderHook(() => useOwnPhoto(account));
    await waitFor(() => expect(result.current?.avatar).toBe(OWN));
  });

  it.each([[null], ['https://lh3.googleusercontent.com/a/vieux']])('garde la photo Google quand le profil vaut %s', async (profile) => {
    readProfileAvatar.mockResolvedValue(profile);
    const account = user(GOOGLE);
    const { result } = renderHook(() => useOwnPhoto(account));
    await act(async () => {});
    expect(readProfileAvatar).toHaveBeenCalledWith('u1');
    expect(result.current?.avatar).toBe(GOOGLE);
  });

  it('une photo retirée disparaît aussitôt', async () => {
    readProfileAvatar.mockResolvedValue(OWN);
    const { result, rerender } = renderHook(({ a }: { a?: string }) => useOwnPhoto(user(a)), { initialProps: { a: GOOGLE as string | undefined } });
    await waitFor(() => expect(result.current?.avatar).toBe(OWN));
    rerender({ a: undefined });
    expect(result.current?.avatar).toBeUndefined();
  });
});
