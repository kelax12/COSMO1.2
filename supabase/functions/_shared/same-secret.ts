// ═══════════════════════════════════════════════════════════════════
// Comparaison d'un secret d'en-tête en temps constant (SV-10)
// Module PUR, exécuté par vitest (`src/edge-audit-serveur.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// `!==` s'arrête au premier caractère différent : la durée de la réponse dit
// combien de caractères étaient justes. Ici la boucle parcourt toujours tout
// le secret attendu.
//
// 🔴 Un secret attendu vide REFUSE : jamais « pas de secret, donc pas de garde ».

const enc = new TextEncoder()

export function sameSecret(given: string | null, expected: string | undefined): boolean {
  if (given === null || !expected) return false
  const a = enc.encode(given)
  const b = enc.encode(expected)
  let diff = a.length ^ b.length
  for (let i = 0; i < b.length; i++) diff |= (a[i] ?? 0) ^ b[i]
  return diff === 0
}
