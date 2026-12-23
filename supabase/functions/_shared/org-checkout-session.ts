// ═══════════════════════════════════════════════════════════════════
// Quelle session de paiement rendre à une organisation ?
//
// Stripe rejoue la même réponse pour une même clé d'idempotence pendant 24 h,
// et refuse la clé si les paramètres ont changé. La clé suit donc la DERNIÈRE
// session du customer, pas le jour : deux clics simultanés la partagent, une
// session payée ou expirée en ouvre une neuve.
//
// TS PUR, aucune API Deno, aucun `npm:` (`src/edge-account-erasure.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════

export interface CheckoutSessionLike {
  id: string
  status: string | null
  url: string | null
  metadata: Record<string, string> | null
}

export interface CheckoutPlan {
  /** Session ouverte identique, à rendre telle quelle. */
  reuseUrl: string | null
  /** Sessions ouvertes périmées : à fermer AVANT d'en créer une, sinon deux paiements possibles. */
  expire: string[]
  /** Partie variable de la clé d'idempotence. */
  keySeed: string
}

/** `sessions` : celles du customer, de la plus récente à la plus ancienne (ordre de Stripe). */
export function planCheckout(sessions: CheckoutSessionLike[], wanted: Record<string, string>): CheckoutPlan {
  const open = sessions.filter((s) => s.status === 'open')
  const same = open.find((s) => s.url && Object.entries(wanted).every(([k, v]) => s.metadata?.[k] === v))
  return {
    reuseUrl: same?.url ?? null,
    expire: open.filter((s) => s !== same).map((s) => s.id),
    keySeed: [sessions[0]?.id ?? 'first', ...Object.keys(wanted).sort().map((k) => wanted[k])].join(':'),
  }
}
