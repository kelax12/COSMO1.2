// Sentry n'est PLUS importe statiquement : il est charge apres le premier
// rendu (arbitrage C-13/C-14). `monitoring` est la seule porte, et elle
// tamponne ce qui arrive avant le chargement.
import * as monitoring from '@/lib/monitoring';
import { resolveMessage } from '@/i18n/catalog';
import { localeStore } from '@/i18n/store';

// ═══════════════════════════════════════════════════════════════════
// NORMALISATION DES ERREURS D'API — et pourquoi c'est une vraie `Error`
// ═══════════════════════════════════════════════════════════════════
//
// Pourquoi une vraie `Error` : un objet littéral (`{ code, message,
// originalMessage }`) lancé par 184 sites rendrait `error instanceof Error` faux
// dans tout le produit, avec trois conséquences :
//
//   1. le prédicat `retry` de React Query retombait sur une chaîne vide, donc
//      la garde « ne pas retenter un refus RLS définitif » ne s'appliquait
//      jamais (`src/lib/query-retry.ts`) ;
//   2. sans PILE, Sentry classe la valeur « Non-Error promise rejection
//      captured », listée dans `ignoreErrors` (`src/main.tsx`) : les erreurs
//      d'API étaient jetées à l'entrée ;
//   3. le détail serveur ne partait que dans un `console.error`, supprimé du
//      build de production (`vite.config.ts → dropConsole`).
//
// ❌ Ne JAMAIS revenir à un objet littéral ici. Ce qu'on lance doit être une
//    `Error` : c'est ce que testent les prédicats en aval, et c'est ce qui
//    donne une pile à Sentry.
// ❌ Ne JAMAIS rendre `error.message` du serveur à l'écran (faille V7/N1).
//    `message` est le texte du catalogue ; le texte serveur reste dans
//    `originalMessage`, pour le diagnostic seulement.

export class ApiError extends Error {
  /** Code stable : code PostgREST/Postgres, ou identifiant métier promu. */
  readonly code: string;
  /** Détail SERVEUR. Diagnostic uniquement, jamais rendu à l'écran (V7/N1). */
  readonly originalMessage?: string;

  constructor(code: string, message: string, originalMessage?: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.originalMessage = originalMessage;
  }
}

/** Conservé pour les appelants qui nommaient la forme de retour. */
export type NormalizedError = ApiError;

/**
 * Message utilisateur associé à un code d'erreur, `null` si le code n'est pas
 * whitelisté (`src/locales/<locale>/errors.json`, section `api`).
 *
 * La locale est lue à CHAQUE appel, jamais mémorisée au niveau du module : une
 * table figée à l'import garderait la langue du premier rendu même après un
 * changement de langue.
 */
const messageForCode = (code: string): string | null =>
  resolveMessage('errors', `api.${code}`, localeStore.locale);

/** Message de repli — toujours défini dans le catalogue de référence. */
const genericMessage = (): string => messageForCode('GENERIC_ERROR') ?? 'GENERIC_ERROR';

/**
 * Lève-toi une erreur métier CATALOGUÉE, au lieu d'une phrase en dur.
 *
 * Pourquoi : les `throw new Error('<littéral>')` de `src/modules/` traversent
 * les clés `mutation.*` (`{{message}}`) et s'affichent tels quels : phrases en
 * dur en français (donc identiques en anglais) ou en anglais (donc non
 * traduites).
 *
 * `makeApiError` est le remplaçant : il rend une `ApiError` dont le `message`
 * vient du catalogue (`errors.api.<code>`), exactement comme si le serveur
 * avait levé `RAISE EXCEPTION '<code>'`. Le contrat de `{{message}}` redevient
 * vrai — il ne reçoit que du texte de catalogue.
 *
 * ⚠️ Un code non catalogué retombe sur le message générique, il ne rend jamais
 *    le code brut à l'écran. Le code reste dans `ApiError.code`, donc
 *    l'appelant peut toujours brancher dessus.
 *
 * ❌ Ne pas ajouter un `throw new Error('<phrase>')` de plus « par parité »
 *    avec les voisins d'un fichier : c'est le tuyau qui est le défaut, pas son
 *    contenu du jour.
 */
export function makeApiError(code: string, originalMessage?: string): ApiError {
  return new ApiError(code, messageForCode(code) ?? genericMessage(), originalMessage ?? code);
}

/**
 * Forme d'un identifiant d'erreur métier : `seat_limit_reached`, `expired_link`…
 * Volontairement stricte — elle ne peut pas matcher une phrase Postgres, qui
 * contient des espaces, des majuscules ou des guillemets.
 */
const BUSINESS_CODE_RE = /^[a-z][a-z0-9_]{2,49}$/;

/**
 * Relais des erreurs métier levées par les fonctions SQL.
 *
 * Nos fonctions signalent leurs refus par `RAISE EXCEPTION 'identifiant'`.
 * PostgREST renvoie alors TOUJOURS le même code générique (`P0001`) et place
 * l'identifiant dans `message` — donc une whitelist indexée par `code` ne peut
 * pas les distinguer, et « lien expiré », « quota de sièges atteint » ou
 * « droits insuffisants » tombaient tous sur le message générique.
 *
 * On ne fait JAMAIS confiance au texte serveur pour l'affichage : il sert
 * uniquement de clé de recherche. Si l'identifiant n'est pas dans le
 * catalogue, on garde le message générique — la garantie de la faille V7/N1
 * (ne jamais rendre `error.message`) reste entière.
 */
const promoteBusinessCode = (raw?: string): string | null => {
  if (!raw) return null;
  const candidate = raw.trim();
  if (!BUSINESS_CODE_RE.test(candidate)) return null;
  return messageForCode(candidate) !== null ? candidate : null;
};

/**
 * Échec de TRANSPORT : aucune réponse du serveur, donc aucun code. postgrest-js
 * ne lève pas dans ce cas, il résout avec `code: ''` et `<nom>: <message>` de
 * l'erreur du navigateur. Ces textes ne sont pas traduits.
 */
const transportCode = (detail: string): 'TIMEOUT' | 'NETWORK_ERROR' | null => {
  if (/timeout|aborted|AbortError/i.test(detail)) return 'TIMEOUT';
  if (/fetch|Load failed|NetworkError|network connection/i.test(detail)) return 'NETWORK_ERROR';
  return null;
};

/**
 * Code stable et message du catalogue pour une erreur rendue par le serveur.
 * Only use the whitelisted message; never the raw server message.
 */
const resolveCode = (raw: string, detail?: string): { code: string; message: string; known: boolean } => {
  const code = raw || transportCode(detail ?? '');
  const catalogued = code ? messageForCode(code) : null;
  if (code && catalogued !== null) return { code, message: catalogued, known: true };
  const business = promoteBusinessCode(detail);
  if (business) return { code: business, message: messageForCode(business) ?? genericMessage(), known: true };
  return { code: code || 'GENERIC_ERROR', message: genericMessage(), known: false };
};

interface ApiErrorLike {
  code?: string;
  message?: string;
  error?: {
    code?: string;
    message?: string;
  };
}

/**
 * Trace le détail SERVEUR là où on pourra le relire, c'est-à-dire pas dans la
 * console : le build de production la vide.
 *
 * Deux niveaux, parce que les deux situations n'ont pas la même valeur :
 *
 *  • Fil d'Ariane systématique. Un `PGRST116` (ressource absente) est un
 *    événement NORMAL ; en faire une alerte noierait le signal. Mais s'il
 *    précède un plantage, il explique souvent le plantage : il a donc sa place
 *    dans le contexte de l'erreur suivante, pas dans une alerte à lui seul.
 *  • Alerte quand le code n'est PAS whitelisté. Là, l'utilisateur vient de voir
 *    « une erreur inattendue est survenue » et personne ne sait laquelle :
 *    c'est exactement l'événement qui doit remonter.
 *
 * ⚠️ Le détail passe par `message`, jamais par `extra`. Le `beforeSend` de
 * `src/main.tsx` nettoie les emails et les UUID de `message`, des valeurs
 * d'exception et des fils d'Ariane — mais PAS de `extra`. Y mettre un message
 * Postgres reviendrait à contourner le seul filtre RGPD du chemin.
 */
const traceServerDetail = (code: string, originalMessage: string, known: boolean): void => {
  const detail = `${code}: ${originalMessage}`;
  monitoring.addBreadcrumb({ category: 'api', level: 'warning', message: detail });
  if (!known) {
    monitoring.captureMessage(`api error non catalogué — ${detail}`, {
      level: 'warning',
      tags: { api_code: code },
    });
  }
};

// Normalise une erreur lancée en une `ApiError` sûre pour l'affichage.
//
// Faille V7/N1 — never surface raw `error.message` to the UI. Postgres errors
// regularly contain internal schema names, UUIDs, and constraint metadata
// (e.g. `duplicate key value violates unique constraint "subscriptions_user_id_key"`).
//
// `message` est ce que l'UI peut rendre. `originalMessage` est pour le
// diagnostic seulement.
export const normalizeApiError = (error: ApiErrorLike | Error | string): ApiError => {
  // Déjà normalisée : la relancer telle quelle. Sans ce court-circuit, la
  // branche `instanceof Error` ci-dessous prendrait le message DU CATALOGUE
  // pour un détail serveur et le remplacerait par le message générique — une
  // erreur nommée redeviendrait anonyme au second passage.
  if (error instanceof ApiError) return error;

  let code = 'GENERIC_ERROR';
  let message = genericMessage();
  let originalMessage: string | undefined;
  let known = false;

  if (typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string') {
    originalMessage = error.message;
    ({ code, message, known } = resolveCode(error.code, originalMessage));
  } else if (typeof error === 'object' && error !== null && 'error' in error && error.error?.code) {
    originalMessage = error.error.message;
    ({ code, message, known } = resolveCode(error.error.code, originalMessage));
  } else if (error instanceof Error) {
    originalMessage = error.message;
    const transport = transportCode(`${error.name}: ${error.message}`);
    if (transport) {
      code = transport;
      message = messageForCode(transport) ?? message;
      known = true;
    }
    // Otherwise: keep the generic message, do not echo error.message to UI.
  } else if (typeof error === 'string') {
    originalMessage = error;
    // Keep generic message — string errors are usually internal.
  }

  if (originalMessage) traceServerDetail(code, originalMessage, known);

  return new ApiError(code, message, originalMessage);
};
