import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MutationObserver, QueryClient } from '@tanstack/react-query';
import { errorCode, isDefinitiveError, shouldRetryIdempotentMutation, shouldRetryMutation, shouldRetryQuery } from './query-retry';
import { normalizeApiError } from './normalizeApiError';
import { TimeoutError } from './withTimeout';

// `normalizeApiError` trace le détail serveur dans Sentry ; sans client
// initialisé c'est un no-op, mais on garde la console propre.
beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

describe('errorCode', () => {
  it('lit le code d\'une ApiError', () => {
    expect(errorCode(normalizeApiError({ code: '42501', message: 'denied' }))).toBe('42501');
  });

  it('lit AUSSI le code d\'une PostgrestError brute, non normalisée', () => {
    expect(errorCode({ code: 'PGRST301', message: 'JWT expired' })).toBe('PGRST301');
  });

  it('rend null quand il n\'y a pas de code exploitable', () => {
    expect(errorCode(new Error('boom'))).toBeNull();
    expect(errorCode('boom')).toBeNull();
    expect(errorCode(null)).toBeNull();
    expect(errorCode({ code: '' })).toBeNull();
  });

  it('ne lit le code que sur un OBJET : une fonction qui porte `.code` n\'en a pas', () => {
    // Test de mutation (AM-3) : sans ce cas, retirer la garde `typeof` ne
    // changeait aucun résultat observé.
    const fn = Object.assign(() => undefined, { code: '42501' });
    expect(errorCode(fn)).toBeNull();
  });
});

describe('isDefinitiveError — un échec NOMMÉ par le serveur ne se rejoue pas', () => {
  it.each(['42501', 'PGRST116', 'PGRST301', '23505', '23503', 'seat_limit_reached', 'expired_link'])(
    '%s est définitif',
    (code) => {
      expect(isDefinitiveError(normalizeApiError({ code, message: 'x' }))).toBe(true);
    },
  );

  it.each(['NETWORK_ERROR', 'GENERIC_ERROR'])('%s reste rejouable (cause inconnue)', (code) => {
    expect(isDefinitiveError(normalizeApiError({ code, message: 'x' }))).toBe(false);
  });

  it('une erreur sans code n\'est pas définitive', () => {
    expect(isDefinitiveError(new Error('boom'))).toBe(false);
  });
});

describe('shouldRetryQuery', () => {
  it('ne retente jamais au-delà du premier échec', () => {
    expect(shouldRetryQuery(1, new Error('boom'))).toBe(false);
    expect(shouldRetryQuery(2, new Error('boom'))).toBe(false);
  });

  it('retente une fois une cause inconnue', () => {
    expect(shouldRetryQuery(0, new Error('boom'))).toBe(true);
  });

  it('retente une coupure réseau — elle, elle peut passer au second essai', () => {
    const networkError = normalizeApiError(new Error('Failed to fetch'));
    expect(networkError.code).toBe('NETWORK_ERROR');
    expect(shouldRetryQuery(0, networkError)).toBe(true);
  });

  // ── La régression que ce module existe pour empêcher ──
  //
  // Avant le correctif : `error instanceof Error` était faux (objet littéral),
  // et le test portait sur le message traduit. Les deux gardes ci-dessous
  // échouaient donc, et un refus RLS repartait pour un tour.
  it('ne retente PAS un refus RLS (42501)', () => {
    expect(shouldRetryQuery(0, normalizeApiError({ code: '42501', message: 'row-level security' }))).toBe(false);
  });

  it('ne retente PAS une erreur PostgREST', () => {
    expect(shouldRetryQuery(0, normalizeApiError({ code: 'PGRST116', message: 'not found' }))).toBe(false);
  });

  it('ne retente PAS un refus métier promu depuis un RAISE EXCEPTION', () => {
    const refusal = normalizeApiError({ code: 'P0001', message: 'seat_limit_reached' });
    expect(refusal.code).toBe('seat_limit_reached');
    expect(shouldRetryQuery(0, refusal)).toBe(false);
  });

  it('ne retente PAS un dépassement de délai (fail-fast iOS)', () => {
    expect(shouldRetryQuery(0, new TimeoutError('Délai dépassé'))).toBe(false);
  });

  it('ne retente PAS un abandon du navigateur', () => {
    expect(shouldRetryQuery(0, new DOMException('The operation was aborted.', 'AbortError'))).toBe(false);
  });
});

describe('shouldRetryMutation (AM-4 : le 23503 de events_task_id_fkey rejoue 1,3 s plus tard)', () => {
  it.each(['23503', '23505', '42501', 'seat_limit_reached'])(
    'ne rejoue jamais un refus nomme %s : il reviendra identique',
    (code) => {
      expect(shouldRetryMutation(0, normalizeApiError({ code, message: 'x' }))).toBe(false);
    },
  );

  it('ne rejoue pas un depassement de delai : l ecriture a pu aboutir, le rejeu la doublerait', () => {
    expect(shouldRetryMutation(0, new TimeoutError('Délai dépassé'))).toBe(false);
  });

  it('ne rejoue pas une coupure : l ecriture a pu aboutir', () => {
    const networkError = normalizeApiError(new Error('Failed to fetch'));
    expect(shouldRetryMutation(0, networkError)).toBe(false);
    expect(shouldRetryIdempotentMutation(0, networkError)).toBe(true);
    expect(shouldRetryIdempotentMutation(1, networkError)).toBe(false);
  });
});

// postgrest-js ne lève pas : il RÉSOUT avec `code: ''` et le nom de l'erreur
// dans `message`. C'est la forme que reçoivent tous les repositories.
describe('échec de transport rendu par postgrest-js', () => {
  const transport = (message: string) => normalizeApiError({ code: '', message });

  it('nomme un délai dépassé et ne le rejoue pas', () => {
    const error = transport('TimeoutError: Request timeout');
    expect(error.code).toBe('TIMEOUT');
    expect(shouldRetryQuery(0, error)).toBe(false);
    expect(shouldRetryMutation(0, error)).toBe(false);
    expect(shouldRetryIdempotentMutation(0, error)).toBe(false);
  });

  it.each(['TypeError: Failed to fetch', 'TypeError: Load failed', 'TypeError: NetworkError when attempting to fetch resource.'])(
    'nomme une coupure : %s',
    (message) => {
      const error = transport(message);
      expect(error.code).toBe('NETWORK_ERROR');
      expect(shouldRetryQuery(0, error)).toBe(true);
    },
  );
});

describe('réponse perdue après écriture', () => {
  it('une création par défaut ne part qu une fois : la ligne est peut-être déjà en base', async () => {
    const rows: string[] = [];
    const client = new QueryClient({ defaultOptions: { mutations: { retry: shouldRetryMutation, retryDelay: 0 } } });
    const create = new MutationObserver(client, {
      mutationFn: async (name: string) => {
        rows.push(name);
        throw normalizeApiError({ code: '', message: 'TypeError: Failed to fetch' });
      },
    });
    await create.mutate('Courses').catch(() => undefined);
    expect(rows).toEqual(['Courses']);
  });

  it('une écriture rejouable sans effet double garde sa reprise', () => {
    const error = normalizeApiError({ code: '', message: 'TypeError: Failed to fetch' });
    expect(shouldRetryIdempotentMutation(0, error)).toBe(true);
    expect(shouldRetryIdempotentMutation(1, error)).toBe(false);
  });
});
