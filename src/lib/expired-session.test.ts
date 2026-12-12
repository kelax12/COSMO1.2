import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { QueryClient, QueryObserver } from '@tanstack/react-query';

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  refreshSession: vi.fn(),
}));
vi.mock('./supabase', () => ({ supabase: { auth } }));

import { installExpiredSessionRecovery, isExpiredJwtError } from './expired-session';
import { makeApiError } from './normalizeApiError';

const session = { access_token: 'jwt', user: { id: 'u1' } };
const expire = () => Object.assign(new Error('JWT expired'), { code: 'PGRST303' });

let qc: QueryClient;
let stop: () => void;

beforeEach(() => {
  auth.getSession.mockReset();
  auth.refreshSession.mockReset();
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  stop = installExpiredSessionRecovery(qc);
});

afterEach(() => {
  stop();
  qc.clear();
});

describe('isExpiredJwtError', () => {
  it('reconnaît PGRST303 et PGRST301, brut ou normalisé', () => {
    expect(isExpiredJwtError({ code: 'PGRST303', message: 'JWT expired' })).toBe(true);
    expect(isExpiredJwtError(makeApiError('PGRST301'))).toBe(true);
  });
  it('TÉMOIN : un refus RLS ou une erreur réseau ne sont pas un jeton expiré', () => {
    for (const e of [{ code: '42501' }, makeApiError('NETWORK_ERROR'), new Error('JWT expired'), null]) {
      expect(isExpiredJwtError(e)).toBe(false);
    }
  });
});

describe('installExpiredSessionRecovery', () => {
  it('relit la session UNE fois puis relance la requête refusée', async () => {
    auth.getSession.mockResolvedValue({ data: { session }, error: null });
    let appels = 0;
    const queryFn = vi.fn(async () => {
      appels += 1;
      if (appels === 1) throw expire();
      return 'ok';
    });
    // Requête observée = active, comme un écran `live` monté.
    const observer = new QueryObserver(qc, { queryKey: ['t'], queryFn });
    const unsub = observer.subscribe(() => {});
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2));
    expect(auth.getSession).toHaveBeenCalledTimes(1);
    expect(auth.refreshSession).not.toHaveBeenCalled();
    await vi.waitFor(() => expect(observer.getCurrentResult().data).toBe('ok'));
    unsub();
  });

  it('une rafale de refus ne lance qu une seule lecture de session', async () => {
    let resoudre: (v: unknown) => void = () => {};
    auth.getSession.mockReturnValue(new Promise((r) => (resoudre = r)));
    const echec = async () => {
      throw expire();
    };
    await Promise.all(['a', 'b', 'c'].map((k) => qc.fetchQuery({ queryKey: [k], queryFn: echec }).catch(() => {})));
    expect(auth.getSession).toHaveBeenCalledTimes(1);
    resoudre({ data: { session: null }, error: null });
  });

  it('ne relance RIEN sans session : la requête partirait en anonyme', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    const refetch = vi.spyOn(qc, 'refetchQueries');
    await qc.fetchQuery({ queryKey: ['x'], queryFn: async () => { throw expire(); } }).catch(() => {});
    await vi.waitFor(() => expect(auth.getSession).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(refetch).not.toHaveBeenCalled();
  });

  it('TÉMOIN : un refus RLS ne touche pas à la session', async () => {
    await qc.fetchQuery({ queryKey: ['y'], queryFn: async () => { throw makeApiError('42501'); } }).catch(() => {});
    await new Promise((r) => setTimeout(r, 0));
    expect(auth.getSession).not.toHaveBeenCalled();
  });

  it('une mutation refusée pour jeton expiré relit aussi la session', async () => {
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    await qc
      .getMutationCache()
      .build(qc, { mutationFn: async () => { throw expire(); } })
      .execute(undefined)
      .catch(() => {});
    await vi.waitFor(() => expect(auth.getSession).toHaveBeenCalledTimes(1));
  });
});
