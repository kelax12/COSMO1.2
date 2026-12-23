// ═══════════════════════════════════════════════════════════════════
// Arrêt immédiat d'un abonnement Stripe, rejouable.
//
// Même geste que `cancel_now` de `stripe-org-subscription` : sans prorata ni
// remboursement. ⚠️ Une panne Stripe REMONTE : l'appelant garde alors
// l'identifiant et refuse d'aller plus loin, jamais « résilié » deviné.
//
// TS PUR, aucune API Deno, aucun `npm:` (`src/edge-account-erasure.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════
import { isResourceMissing } from './stripe-errors.ts'

export interface StripeSubscriptions {
  retrieve(id: string): Promise<{ status: string }>
  cancel(id: string): Promise<unknown>
}

export async function stopSubscription(api: StripeSubscriptions, id: string): Promise<void> {
  let status: string
  try {
    status = (await api.retrieve(id)).status
  } catch (err) {
    if (isResourceMissing(err)) return
    throw err
  }
  if (status === 'canceled' || status === 'incomplete_expired') return
  await api.cancel(id)
}
