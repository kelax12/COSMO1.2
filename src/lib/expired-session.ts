import type { QueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';
import { errorCode } from './query-retry';

// ═══════════════════════════════════════════════════════════════════
// JETON EXPIRÉ : relire la session une fois, au lieu de sonder à vide
// ═══════════════════════════════════════════════════════════════════
//
// Pourquoi : quand le rafraîchissement automatique d'auth-js manque son
// rendez-vous, chaque requête rend 401 `PGRST303` ; les écrans `live` de
// /entreprise resondaient toutes les 20 s avec le même jeton mort.
//
// La règle : au premier refus « jeton expiré », `getSession()` (une seule à
// la fois). Elle rafraîchit le jeton s'il a expiré ; si le rafraîchissement
// échoue, auth-js efface la session et émet `SIGNED_OUT` (AuthContext ramène
// à la landing). Avec une session, on relance les requêtes actives en erreur.
// `getSession()`, jamais `refreshSession()` : même raison que `mobileFocus.ts`.

/** `PGRST303` : JWT expiré (PostgREST 12+). `PGRST301` : JWT illisible ou expiré (versions antérieures). */
const EXPIRED_JWT_CODES: ReadonlySet<string> = new Set(['PGRST303', 'PGRST301']);

export function isExpiredJwtError(error: unknown): boolean {
  const code = errorCode(error);
  return code !== null && EXPIRED_JWT_CODES.has(code);
}

export function installExpiredSessionRecovery(qc: QueryClient) {
  let enVol: Promise<void> | null = null;

  const recover = () => {
    if (enVol) return;
    enVol = (async () => {
      let hasSession = false;
      try {
        const { data } = await supabase.auth.getSession();
        hasSession = !!data.session;
      } catch {
        // hors ligne : le prochain refus réessaiera
      }
      if (hasSession) await qc.refetchQueries({ type: 'active', predicate: (q) => isExpiredJwtError(q.state.error) });
    })().finally(() => {
      enVol = null;
    });
  };

  const unsubQueries = qc.getQueryCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error' && isExpiredJwtError(event.action.error)) recover();
  });
  const unsubMutations = qc.getMutationCache().subscribe((event) => {
    if (event.type === 'updated' && event.action.type === 'error' && isExpiredJwtError(event.action.error)) recover();
  });
  return () => {
    unsubQueries();
    unsubMutations();
  };
}
