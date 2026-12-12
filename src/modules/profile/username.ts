// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Pseudo : format, mots réservés, dérivation du nom
//
// ⚠️ Copie de la SQL de la mig. 270 (`is_reserved_username`,
// `username_from_name`, `available_username`) : la démo et l'aide à la saisie
// s'en servent, la base reste la frontière (CHECK, trigger, index unique).
// Toute retouche d'un côté se reporte à l'autre ; `username.test.ts` fige les
// cas de la preuve 270.
// ═══════════════════════════════════════════════════════════════════

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

const RESERVED = new Set([
  // routes et pages
  'admin', 'api', 'app', 'assets', 'auth', 'blog', 'guide', 'login', 'logout', 'signup',
  'register', 'settings', 'parametres', 'dashboard', 'tasks', 'taches', 'agenda',
  'habits', 'habitudes', 'okr', 'okrs', 'statistics', 'statistiques', 'entreprise',
  'enterprise', 'organization', 'organisation', 'premium', 'invite', 'hebdo',
  'profil', 'profile', 'u', 'user', 'users', 'me', 'moi', 'help', 'aide', 'support',
  'contact', 'legal', 'cgu', 'privacy', 'about', 'a_propos', 'status', 'www', 'mail',
  'email', 'billing', 'stripe', 'webhook', 'security', 'securite',
  // marque et autorité
  'cosmo', 'thecosmo', 'cosmo_app', 'team', 'equipe', 'root', 'system', 'staff',
  'official', 'officiel', 'moderator', 'moderateur', 'null', 'undefined', 'anonymous',
  // insultes, mots exacts
  'con', 'conne', 'pute', 'putain', 'merde', 'batard', 'nique', 'fdp', 'pd', 'shit',
  'cunt', 'dick', 'slut', 'nazi',
]);

const RESERVED_ROOTS = /(fuck|salope|connard|connasse|encul|nigger|nigga|faggot|hitler|whore|bitch|asshole)/;

/** Même normalisation que le trigger `profiles_username_rules` : minuscules, sans espaces autour, sans `@`. */
export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase();
}

export function isReservedUsername(value: string): boolean {
  const v = value.toLowerCase();
  return RESERVED.has(v) || RESERVED_ROOTS.test(v);
}

export type UsernameProblem = 'format' | 'reserved';

/** `null` si le pseudo est acceptable (hors doublon, que seule la base connaît). */
export function usernameProblem(value: string): UsernameProblem | null {
  const v = normalizeUsername(value);
  if (!USERNAME_RE.test(v)) return 'format';
  if (isReservedUsername(v)) return 'reserved';
  return null;
}

const FROM = 'àâäáãåçéèêëíìîïñóòôöõúùûüýÿ';
const TO = 'aaaaaaceeeeiiiinooooouuuuyy';

/** « Élodie Martin » → « elodie_martin » ; `null` sous 3 caractères utiles. 17 au plus. */
export function usernameFromName(name: string | null | undefined): string | null {
  const translated = [...(name ?? '').toLowerCase()]
    .map((c) => {
      const i = FROM.indexOf(c);
      return i >= 0 ? TO[i] : c;
    })
    .join('');
  const base = translated.replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 17).replace(/^_+|_+$/g, '');
  return base.length >= 3 ? base : null;
}

/**
 * Suffixe `user_` : entier uniforme de 0 à 99 999 tiré par `crypto` (CodeQL
 * js/insecure-randomness), par rejet au-delà du dernier multiple de 100 000
 * (sans biais, CodeQL js/biased-cryptographic-random).
 */
function cryptoSuffix(): number {
  const limit = 2 ** 32 - (2 ** 32 % 100000);
  for (;;) {
    const x = crypto.getRandomValues(new Uint32Array(1))[0];
    if (x < limit) return x % 100000;
  }
}

/** Premier pseudo libre : base, base2… ; sinon `user_` + 5 chiffres. `suffix` injecté pour les tests. */
export function availableUsername(
  base: string | null,
  taken: ReadonlySet<string>,
  suffix: () => number = cryptoSuffix,
): string {
  if (base && /^[a-z0-9_]{3,17}$/.test(base)) {
    for (let i = 1; i <= 999; i++) {
      const tryName = i === 1 ? base : `${base}${i}`;
      if (!isReservedUsername(tryName) && !taken.has(tryName)) return tryName;
    }
  }
  for (;;) {
    const tryName = `user_${String(suffix()).padStart(5, '0')}`;
    if (!taken.has(tryName)) return tryName;
  }
}
