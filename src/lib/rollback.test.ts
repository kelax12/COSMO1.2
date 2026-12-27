import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { rollbackQueries } from './rollback';

describe('rollbackQueries', () => {
  it('rend l instantané, puis relit la base : une autre modification réussie revient à l écran', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    const key = ['items'];
    // La base porte la modification B, réussie pendant que A échouait.
    const queryFn = vi.fn().mockResolvedValue(['a', 'b modifié']);
    qc.setQueryData(key, ['a optimiste', 'b modifié']);
    const stop = new QueryObserver(qc, { queryKey: key, queryFn }).subscribe(() => {});

    rollbackQueries(qc, [[key, ['a', 'b']]]);
    expect(qc.getQueryData(key)).toEqual(['a', 'b']);
    await vi.waitFor(() => expect(qc.getQueryData(key)).toEqual(['a', 'b modifié']));
    stop();
  });

  it('sans instantané, ne touche à rien', () => {
    const qc = new QueryClient();
    qc.setQueryData(['x'], 1);
    rollbackQueries(qc, undefined);
    rollbackQueries(qc, [[['x'], undefined]]);
    expect(qc.getQueryData(['x'])).toBe(1);
  });
});
