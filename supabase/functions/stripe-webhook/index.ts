import Stripe from 'npm:stripe@14.21.0'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { withTrace } from '../_shared/trace.ts'
import { opsAlert } from '../_shared/alert.ts'
import { tierFromPriceId, FREE_TIER_MAX_MEMBERS } from '../_shared/org-tiers.ts'
import { resolveTierMatch } from '../_shared/org-stripe-prices.ts'
import { payerToRecord } from '../_shared/org-payer.ts'
import { receiptMail, subscriptionConfirmationMail } from '../_shared/billing-mail-text.ts'
import { sendBillingMail } from '../_shared/billing-mail.ts'
import { withdrawalDeadline } from '../_shared/refund-amount.ts'
import { refundedBeforeCents } from '../_shared/refund-replay.ts'
import { decideSubscriptionEvent, type SubscriptionEventType } from '../_shared/subscription-event.ts'

const APP_URL = Deno.env.get('APP_URL') ?? 'https://thecosmo.app'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY') ?? '', {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
})

const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
)

/**
 * 🔴 SV-6 (audit serveur du 2026-10-24) : le secret était lu `?? ''`. Absent,
 * chaque event Stripe repartait en 400 « Invalid signature », exactement comme
 * une requête forgée : aucune alerte, Stripe qui retente puis désactive
 * l'endpoint, et des paiements jamais appliqués ni journalisés. On refuse
 * FERMÉ (rien n'est traité sans signature vérifiable) et BRUYANT.
 */
const WEBHOOK_SECRET = Deno.env.get('STRIPE_WEBHOOK_SECRET')

Deno.serve(withTrace('stripe-webhook', async (req) => {
  // L-13 — Stripe only POSTs; reject other methods early without parsing.
  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }

  if (!WEBHOOK_SECRET) {
    await opsAlert('stripe-webhook', 'STRIPE_WEBHOOK_SECRET absent : aucun event Stripe ne peut etre verifie ni traite, Stripe va retenter')
    return new Response('Webhook not configured', { status: 503 })
  }

  const signature = req.headers.get('stripe-signature')
  const body = await req.text()

  let event: Stripe.Event

  try {
    event = await stripe.webhooks.constructEventAsync(
      body,
      signature ?? '',
      WEBHOOK_SECRET,
    )
  } catch (err) {
    // Log the full error server-side, but never echo it back to anonymous
    // callers — the message reveals webhook secret configuration state and
    // SDK internals. Faille N9.
    console.error('Webhook signature verification failed:', err)
    return new Response('Invalid signature', { status: 400 })
  }

  // M-4 / M-5 — Idempotency check happens BEFORE handler (dedup), but the
  // "processed" marker is only written AFTER the handler succeeds. The
  // previous flow marked the event processed first, so a handler crash
  // turned at-least-once delivery into at-most-once and silently dropped
  // the event (Stripe never retries an event marked done).
  //
  // Pre-check ignores 23505 (concurrent delivery) and lets two parallel
  // workers race; the handlers are idempotent (upserts). The post-handler
  // INSERT then becomes the durable "done" marker.
  //
  // ⚠️ L'ERREUR DE LECTURE N'EST PAS IGNORABLE (audit Stripe 2026-09-02). Elle
  // l'était : `const { data } = await …` jetait `error`, donc une panne de
  // lecture se lisait « jamais traité » et rejouait les handlers. La plupart
  // sont des upserts, donc idempotents — mais un handler non idempotent
  // (historiquement `bump_win_streak`, supprimé par C-04) rejouerait son effet.
  // On renvoie 500 : Stripe retente, et la lecture rétablie tranchera.
  const { data: alreadyProcessed, error: dedupReadError } = await supabaseAdmin
    .from('processed_stripe_events')
    .select('id')
    .eq('id', event.id)
    .maybeSingle()
  if (dedupReadError) {
    console.error('processed_stripe_events read error:', dedupReadError)
    await opsAlert(
      'stripe-webhook',
      `lecture du marqueur d idempotence impossible pour l event ${event.id} — 500 pour forcer un retry plutot que de risquer un rejeu`,
    )
    return new Response('Internal error', { status: 500 })
  }
  if (alreadyProcessed) {
    return new Response(JSON.stringify({ received: true, deduped: true }), {
      headers: { 'Content-Type': 'application/json' },
    })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session
        // Routage : une session portant `org_id` appartient à l'univers
        // entreprise, jamais à l'abonnement particulier (et réciproquement).
        if (session.metadata?.org_id) await handleOrgCheckoutCompleted(session)
        else await handleCheckoutCompleted(session)
        break
      }
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        // SEC-08 : l'événement désigne l'abonnement, il ne dit pas son état.
        await handleSubscriptionEvent(event.type, event.data.object as Stripe.Subscription)
        break
      }
      case 'invoice.payment_succeeded': {
        const invoice = event.data.object as Stripe.Invoice
        const orgId = await orgIdFromInvoice(invoice)
        // Journal AVANT les handlers métier : `org_subscriptions` est muté en
        // place, donc si l'écriture métier échoue à mi-chemin, on veut quand
        // même la trace de l'encaissement. Une ligne journalisée sans état
        // produit à jour se rattrape ; l'inverse, non.
        await recordPayment(event, invoice, orgId)
        if (orgId) await handleOrgInvoicePaid(orgId, invoice)
        else await handleInvoicePaymentSucceeded(invoice)
        break
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice
        const orgId = await orgIdFromInvoice(invoice)
        // Un échec de paiement est un mouvement, pas un non-événement : il
        // explique un trou dans la séquence des encaissements. Un journal qui
        // ne montre que les succès se lit mal en contrôle.
        await recordPayment(event, invoice, orgId)
        if (orgId) await handleOrgInvoiceFailed(orgId, invoice)
        else await handleInvoicePaymentFailed(invoice)
        break
      }
      case 'charge.refunded': {
        // ═══════════════════════════════════════════════════════════
        // C-65 — LA LIGNE COMPENSATOIRE
        // ═══════════════════════════════════════════════════════════
        //
        // 🔴 « Jamais une modification de la ligne d'origine : la table est
        // scellée par `row_hash` et `verify_payment_chain()` recalcule chaque
        // hash depuis les colonnes. Un remboursement s'écrit comme en
        // comptabilité, par une écriture de sens inverse. »
        //
        // C'est le SEUL endroit où un remboursement entre au journal :
        // `stripe-org-refund` crée le remboursement chez Stripe et n'écrit
        // rien ici. Un journal scellé n'a qu'un écrivain, et son idempotence
        // tient à `stripe_event_id`, qui est unique.
        const charge = event.data.object as Stripe.Charge
        await recordRefund(event, charge)
        break
      }
      default:
        // Ignore unhandled events
        break
    }
  } catch (err) {
    console.error(`Error handling event ${event.type}:`, err)
    // Alerting P1 (audit 2026-06-10) : un handler qui échoue déclenche les
    // retries Stripe ; si l'erreur persiste, Stripe finit par abandonner →
    // perte de revenu silencieuse. Résumé générique only (pas d'err brut).
    await opsAlert('stripe-webhook', `handler failed for event type ${event.type} (id ${event.id}) — Stripe will retry`)
    return new Response('Internal error', { status: 500 })
  }

  // Mark as processed only AFTER the handler succeeded. Race with concurrent
  // delivery → one INSERT wins, the other 23505 (treated as success); both
  // handlers ran but our writes are idempotent. Any other DB error → 500 so
  // Stripe retries the event (the idempotent handler will re-converge).
  const { error: dedupError } = await supabaseAdmin
    .from('processed_stripe_events')
    .insert({
      id: event.id,
      event_type: event.type,
      created_at: new Date(event.created * 1000).toISOString(),
    })
  if (dedupError) {
    const code = (dedupError as { code?: string }).code
    if (code !== '23505') {
      // Persistence failure (schema drift, RLS, network) — without the marker
      // we lose idempotency. Force Stripe to retry. Faille M-5.
      console.error('processed_stripe_events insert error:', dedupError)
      await opsAlert('stripe-webhook', `idempotency marker insert failed for event ${event.id} (code ${code ?? 'unknown'}) — forcing Stripe retry`)
      return new Response('Internal error', { status: 500 })
    }
  }

  // Rétention (audit archi 2026-08-07) : `processed_stripe_events` était
  // INSÉRÉE et jamais purgée — croissance linéaire et perpétuelle. Stripe
  // cesse de re-livrer après ~3 jours, donc une ligne de plus de 90 jours ne
  // protège plus de rien. Purge opportuniste, adossée au trafic réel : pas de
  // pg_cron à activer, et fire-and-forget car une purge ratée ne doit
  // évidemment pas faire échouer le traitement d'un paiement.
  void supabaseAdmin.rpc('prune_processed_stripe_events').then(({ error }) => {
    if (error) console.error('prune_processed_stripe_events failed:', error.message)
  })

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
}))

// ─── Event handlers ────────────────────────────────────────────────

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (session.mode !== 'subscription' || !session.subscription) return

  const supabaseUid = session.metadata?.supabase_uid
  if (!supabaseUid) {
    // Un paiement encaissé dont on ne sait pas à qui l'appliquer. Le `return`
    // seul faisait écrire le marqueur d'idempotence : Stripe ne re-livrait
    // jamais, et rien nulle part ne le disait. On ALERTE, puis on rend la main.
    //
    // Pas de `throw` : une metadata absente est déterministe, un rejeu de
    // Stripe échouerait identiquement pendant trois jours pour rien. Ce qui
    // manquait, c'est quelqu'un qui l'apprenne.
    console.error('checkout.session.completed: missing supabase_uid in metadata')
    await opsAlert(
      'stripe-webhook',
      `checkout.session.completed sans supabase_uid (session ${session.id}) — paiement encaisse, abonnement NON applique, reprise manuelle requise`,
    )
    return
  }

  const subscription = await stripe.subscriptions.retrieve(session.subscription as string)
  await applySubscriptionToDb(supabaseUid, subscription, session.customer as string)
}

/**
 * `customer.subscription.updated|deleted`, perso et organisation (SEC-08).
 *
 * 🔴 Stripe ne garantit pas l'ordre de livraison. Appliquer `event.data.object`
 * faisait d'un `updated` ancien livré après le `deleted` une résurrection de
 * l'abonnement résilié. On RELIT donc l'état courant, comme les handlers de
 * checkout et de facture, et la décision (`_shared/subscription-event.ts`,
 * testée) ne regarde que lui : deux événements dans n'importe quel ordre
 * relisent le même état et convergent.
 *
 * ❌ Ne jamais retomber sur la charge de l'événement si la relecture échoue :
 *    le `retrieve` qui lève produit un 500, Stripe retente. Une panne de
 *    lecture n'est jamais un « pas de ligne », ni un « garde l'ancien état ».
 */
async function handleSubscriptionEvent(type: SubscriptionEventType, fromEvent: Stripe.Subscription) {
  const current = await stripe.subscriptions.retrieve(fromEvent.id)
  const decision = decideSubscriptionEvent(type, fromEvent.id, current)
  if (decision.action === 'retry') {
    // Le `catch` du routeur alerte et rend 500 : Stripe retente.
    throw new Error(`subscription event ${type} not applicable: ${decision.reason}`)
  }

  // Routage sur l'état RELU : une organisation reste une organisation.
  if (current.metadata?.org_id) {
    if (decision.action === 'terminate') await handleOrgSubscriptionDeleted(current)
    else await handleOrgSubscriptionUpdated(current)
  } else {
    if (decision.action === 'terminate') await handleSubscriptionDeleted(current)
    else await handleSubscriptionUpdated(current)
  }
}

async function handleSubscriptionUpdated(subscription: Stripe.Subscription) {
  const uid = await getUidFromCustomer(subscription.customer as string)
  if (!uid) return
  // Generic update event (billing address, payment method, etc.) — plan,
  // status et period_end sont les seuls états portés par la ligne.
  await applySubscriptionToDb(uid, subscription, subscription.customer as string)
}

async function handleSubscriptionDeleted(subscription: Stripe.Subscription) {
  const uid = await getUidFromCustomer(subscription.customer as string)
  if (!uid) return

  // Même garde asymétrique que côté organisation (finding S-5), qui n'existait
  // que là : un event qui DÉGRADE ne s'applique qu'à l'abonnement ENREGISTRÉ.
  //
  // Sans le filtre, le scénario « résiliation puis réabonnement » ramène le
  // compte au gratuit : le `customer.subscription.deleted` de l'ANCIEN
  // abonnement peut être livré APRÈS le `checkout.session.completed` du
  // nouveau, et l'écriture ne portait que sur `user_id`. Le client venait de
  // repayer et perdait son premium, sans que rien ne le signale.
  //
  // ⚠️ `stripe_subscription_id` sort du payload : on ne peut pas à la fois
  // filtrer sur une colonne et la réécrire. Elle vaut déjà `subscription.id`
  // dans la seule ligne que ce filtre peut atteindre.
  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({
      plan: 'free',
      status: 'cancelled',
      current_period_end: null,
    })
    .eq('user_id', uid)
    .eq('stripe_subscription_id', subscription.id)
  // Une lecture/écriture en panne ne doit pas passer pour « rien à faire » :
  // on relance, Stripe re-livre. En cas de doute, faire retenter Stripe.
  if (error) throw error
}

/**
 * Journal d'encaissement inaltérable (mig. 125, CGI art. 286-I-3° bis).
 *
 * Écrit UNE ligne append-only par mouvement de paiement. La table refuse tout
 * UPDATE et tout DELETE par trigger, y compris venant d'ici : `service_role`
 * contourne la RLS mais pas les triggers. Le hash de chaînage est posé côté
 * base, jamais par ce code — sinon le sceau vaudrait ce que vaut le client.
 *
 * ❌ Ne JAMAIS faire échouer le webhook si le journal échoue. Stripe
 *    rejouerait l'événement, les handlers métier tourneraient une seconde
 *    fois, et l'idempotence de `stripe_event_id` rejetterait le doublon de
 *    journal : on aurait perdu la trace ET rejoué le métier. On alerte, on
 *    continue. Un trou dans le journal est visible ; un webhook en échec
 *    permanent est une perte de revenu silencieuse.
 *
 * ❌ Ne JAMAIS y stocker l'objet Stripe entier : il porte des données de carte.
 */
/**
 * Écrit la ligne COMPENSATOIRE d'un remboursement (C-65).
 *
 * 🔴 MONTANT NÉGATIF, et c'est tout le point. La table est append-only et
 * scellée : on ne corrige pas une ligne, on en écrit une de sens inverse.
 * `verify_payment_chain()` reste donc vraie, et la somme du journal donne le
 * net encaissé sans avoir à interpréter quoi que ce soit.
 *
 * ⚠️ `amount_refunded` et pas `amount` : un remboursement PARTIEL (le prorata
 * annuel en est un) ne rend pas la totalité de la charge. Utiliser `amount`
 * écrirait une compensation plus grosse que le remboursement réel, et le
 * journal cesserait de correspondre à la banque.
 *
 * ⚠️ Ce champ est un CUMUL sur la charge : au second remboursement partiel, il
 * contient le premier, déjà écrit. On n'écrit que ce que CET event a rendu.
 */
async function recordRefund(event: Stripe.Event, charge: Stripe.Charge) {
  try {
    // Le rattachement se fait par la FACTURE, comme pour un encaissement :
    // c'est elle qui porte l'organisation.
    let orgId: string | null = null
    if (charge.invoice) {
      const invoiceId = typeof charge.invoice === 'string' ? charge.invoice : charge.invoice.id
      const { data, error } = await supabaseAdmin
        .from('payment_records')
        .select('org_id, user_id')
        .eq('stripe_invoice_id', invoiceId)
        .not('org_id', 'is', null)
        .limit(1)
        .maybeSingle()
      // ⚠️ Lecture qui décide d'un RATTACHEMENT : elle ne doit pas avaler son
      // erreur. Une ligne compensatoire orpheline se rapproche mal, et le
      // journal fiscal est ce qu'on produit en contrôle.
      if (error) throw error
      orgId = data?.org_id ?? null
    }

    const { error } = await supabaseAdmin.from('payment_records').insert({
      stripe_event_id: event.id,
      event_type: event.type,
      stripe_invoice_id: typeof charge.invoice === 'string' ? charge.invoice : (charge.invoice?.id ?? null),
      stripe_customer_id: (charge.customer as string) ?? null,
      org_id: orgId,
      user_id: null,
      // 🔴 NÉGATIF. C'est ce qui en fait une écriture de sens inverse.
      amount_cents: -(charge.amount_refunded - refundedBeforeCents(event.data.previous_attributes)),
      currency: (charge.currency ?? 'eur').toLowerCase(),
      occurred_at: new Date(event.created * 1000).toISOString(),
      payload: {
        charge_id: charge.id ?? null,
        refunded_in_full: charge.refunded ?? false,
        original_amount: charge.amount ?? null,
      },
    })

    // 23505 = rejeu du même event. C'est l'idempotence qui fonctionne.
    const code = (error as { code?: string } | null)?.code
    if (error && code !== '23505') {
      console.error('payment_records refund insert error:', error)
      await opsAlert(
        'stripe-webhook',
        `ligne compensatoire NON ecrite pour l event ${event.id} (code ${code ?? 'inconnu'}) — le journal fiscal montre un encaissement sans son remboursement`,
      )
    }
  } catch (err) {
    console.error('recordRefund failed:', err)
    await opsAlert('stripe-webhook', `recordRefund a leve pour l event ${event.id} — trou dans le journal fiscal`)
  }
}

async function recordPayment(
  event: Stripe.Event,
  invoice: Stripe.Invoice,
  orgId: string | null,
) {
  try {
    // Le montant qui compte est celui réellement payé pour un succès, et le
    // montant dû pour un échec : `amount_paid` vaut 0 sur un échec, ce qui
    // rendrait la ligne illisible.
    const succeeded = event.type === 'invoice.payment_succeeded'
    const amount = succeeded
      ? (invoice.amount_paid ?? 0)
      : (invoice.amount_due ?? 0)

    // Un abonnement particulier n'a pas d'org : on remonte l'uid par le
    // customer, en réutilisant la garde qui refuse un customer d'organisation.
    //
    // ⚠️ `getUidFromCustomer` LÈVE désormais sur panne de lecture, et c'est
    // voulu pour les handlers métier. Ici on ne veut PAS ce comportement : une
    // ligne de journal sans `user_id` reste une ligne de journal, alors qu'une
    // ligne absente est un trou dans une pièce fiscale. Le montant, la date et
    // l'identifiant Stripe suffisent au rapprochement comptable.
    let userId: string | null = null
    if (!orgId) {
      try {
        userId = await getUidFromCustomer(invoice.customer as string)
      } catch (err) {
        console.error('recordPayment: uid lookup failed, journaling without user_id:', err)
      }
    }

    const { error } = await supabaseAdmin.from('payment_records').insert({
      stripe_event_id: event.id,
      event_type: event.type,
      stripe_invoice_id: invoice.id ?? null,
      stripe_customer_id: (invoice.customer as string) ?? null,
      org_id: orgId,
      user_id: userId,
      amount_cents: amount,
      currency: (invoice.currency ?? 'eur').toLowerCase(),
      occurred_at: new Date(event.created * 1000).toISOString(),
      payload: {
        number: invoice.number ?? null,
        billing_reason: invoice.billing_reason ?? null,
        subscription: (invoice.subscription as string) ?? null,
        hosted_invoice_url: invoice.hosted_invoice_url ?? null,
      },
    })

    // 23505 = rejeu du même event. C'est l'idempotence qui fonctionne, pas
    // une erreur : la ligne d'origine est déjà scellée dans la chaîne.
    const code = (error as { code?: string } | null)?.code
    if (error && code !== '23505') {
      console.error('payment_records insert error:', error)
      await opsAlert(
        'stripe-webhook',
        `journal d encaissement NON ecrit pour l event ${event.id} (code ${code ?? 'inconnu'}) — trou dans le journal fiscal`,
      )
    }
  } catch (err) {
    console.error('recordPayment failed:', err)
    await opsAlert('stripe-webhook', `recordPayment a leve pour l event ${event.id} — trou dans le journal fiscal`)
  }
}

async function handleInvoicePaymentSucceeded(invoice: Stripe.Invoice) {
  if (!invoice.subscription) return
  const subscription = await stripe.subscriptions.retrieve(invoice.subscription as string)
  const uid = await getUidFromCustomer(invoice.customer as string)
  if (!uid) return
  await applySubscriptionToDb(uid, subscription, invoice.customer as string)
}

async function handleInvoicePaymentFailed(invoice: Stripe.Invoice) {
  if (!invoice.customer) return
  const uid = await getUidFromCustomer(invoice.customer as string)
  if (!uid) return

  // Même garde que `handleSubscriptionDeleted` (finding S-5) : une facture
  // impayée d'un abonnement ABANDONNÉ ne doit pas passer en `expired` celui
  // qui vient d'être souscrit. Une facture de cycle porte toujours son
  // abonnement ; sans lui, on ne sait pas de quoi l'event parle, et on ne
  // dégrade rien plutôt que de dégrader au hasard.
  const subscriptionId = invoice.subscription
  if (typeof subscriptionId !== 'string') {
    console.error('invoice.payment_failed: no subscription on invoice, skipping downgrade')
    return
  }

  const { error } = await supabaseAdmin
    .from('subscriptions')
    .update({ status: 'expired' })
    .eq('user_id', uid)
    .eq('stripe_subscription_id', subscriptionId)
  if (error) throw error
}

// ─── Persistence ───────────────────────────────────────────────────

async function applySubscriptionToDb(
  userId: string,
  subscription: Stripe.Subscription,
  customerId: string,
) {
  const isActive = subscription.status === 'active' || subscription.status === 'trialing'
  const periodEnd = new Date(subscription.current_period_end * 1000)

  // 🗑️ C-04 (2026-09-04) — `premium_tokens` et `win_streak` ne sont plus
  // écrits : le système de jetons premium a été supprimé, et les colonnes
  // avec lui. La ligne ne porte plus que l'état de l'abonnement, entièrement
  // dérivé de l'event Stripe — donc rien à préserver d'un event à l'autre, et
  // plus aucune écriture non idempotente dans ce fichier.
  const payload = {
    user_id: userId,
    plan: isActive ? 'premium' : 'free',
    status: isActive ? 'active' : 'cancelled',
    current_period_end: isActive ? periodEnd.toISOString() : null,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
  }

  // Atomic upsert keyed by user_id — replaces the previous UPDATE-then-INSERT
  // pattern that had a race window producing duplicate-key errors. Faille U2.
  const { error } = await supabaseAdmin
    .from('subscriptions')
    .upsert(payload, { onConflict: 'user_id' })
  if (error) {
    console.error('applySubscriptionToDb upsert error:', error)
    throw error
  }
}

/**
 * Customer Stripe → uid COSMO, ou `null` si ce n'est pas un customer particulier.
 *
 * ⚠️ L'ERREUR DE LECTURE EST RELANCÉE (audit Stripe 2026-09-02), pour la même
 * raison qui l'a fait relancer dans `orgIdFromInvoice` : une panne de lecture
 * est indiscernable d'un « pas d'utilisateur ». En l'avalant, tous les
 * appelants faisaient `if (!uid) return` — un succès silencieux, donc le
 * marqueur d'idempotence écrit et Stripe qui ne re-livre jamais. Un paiement
 * encaissé sans que l'abonnement soit appliqué, et personne pour le voir.
 *
 * ⚠️ `maybeSingle()` LÈVE si plusieurs lignes partagent le customer. Côté
 * organisation, une contrainte UNIQUE l'interdit (mig. 101) et le commentaire
 * s'appuie dessus ; côté particulier cette contrainte MANQUE (mesuré en prod le
 * 2026-09-02 : 0 doublon aujourd'hui, aucune garde demain) — cf. mig. 134.
 */
async function getUidFromCustomer(customerId: string): Promise<string | null> {
  // Try subscriptions table first (fastest)
  const { data, error } = await supabaseAdmin
    .from('subscriptions')
    .select('user_id')
    .eq('stripe_customer_id', customerId)
    .maybeSingle()
  if (error) {
    console.error('getUidFromCustomer lookup error:', error)
    throw error
  }

  if (data?.user_id) return data.user_id

  // Fallback: look up customer metadata in Stripe
  const customer = await stripe.customers.retrieve(customerId)
  if (customer.deleted) return null
  // Garde-fou entreprise : un customer portant `org_id` appartient à une
  // ORGANISATION et ne doit JAMAIS se résoudre en un uid particulier. Sans ce
  // test, une facture d'organisation dont le routage a échoué retombait sur la
  // branche particulier et écrasait l'abonnement PERSONNEL du propriétaire
  // (plan, status, période) — le tout en renvoyant un succès, donc sans
  // jamais être re-livrée par Stripe.
  if ((customer as Stripe.Customer).metadata?.org_id) return null
  return (customer as Stripe.Customer).metadata?.supabase_uid ?? null
}

// ─── Univers ENTREPRISE ────────────────────────────────────────────
//
// Écrit exclusivement dans `org_subscriptions` : palier, quota de sièges et
// périodicité, qui n'existent pas côté abonnement particulier.

const env = (name: string) => Deno.env.get(name)

/**
 * Les invoices ne portent pas nos metadata : on remonte à l'org par le
 * customer Stripe, dont l'unicité est garantie en base (contrainte UNIQUE sur
 * `org_subscriptions.stripe_customer_id`, mig. 101) — c'est ce qui rend ce
 * `maybeSingle()` sûr.
 * `null` = ce n'est pas une facture d'organisation.
 *
 * ⚠️ L'erreur de requête est RELANCÉE, jamais avalée. Une panne de lecture est
 * indiscernable d'un « pas d'org » : en avalant l'erreur, une facture
 * d'organisation partait sur la branche particulier, y écrasait l'abonnement
 * personnel du propriétaire, et le handler renvoyait un succès — donc le
 * marqueur d'idempotence était écrit et Stripe ne re-livrait jamais. Un throw
 * ici produit un 500, et Stripe retente (~3 jours) : c'est exactement l'ordre
 * « marqueur écrit seulement après succès du handler » (faille M-5), auquel
 * cette fonction était la seule à se soustraire.
 */
async function orgIdFromInvoice(invoice: Stripe.Invoice): Promise<string | null> {
  if (!invoice.customer) return null
  const { data, error } = await supabaseAdmin
    .from('org_subscriptions')
    .select('org_id')
    .eq('stripe_customer_id', invoice.customer as string)
    .maybeSingle()
  if (error) {
    console.error('orgIdFromInvoice lookup error:', error)
    throw error
  }
  return data?.org_id ?? null
}

async function handleOrgCheckoutCompleted(session: Stripe.Checkout.Session) {
  if (session.mode !== 'subscription' || !session.subscription) return

  const orgId = session.metadata?.org_id
  if (!orgId) {
    // Même raisonnement que côté particulier : ce handler n'est atteint QUE
    // parce que le routage a lu `org_id`, donc son absence ici est une
    // incohérence, pas un cas nominal. Elle ne doit pas disparaître.
    await opsAlert(
      'stripe-webhook',
      `org checkout.session.completed sans org_id (session ${session.id}) — paiement encaisse, palier NON applique`,
    )
    return
  }

  const subscription = await stripe.subscriptions.retrieve(session.subscription as string)

  // Code promo réellement appliqué — INFORMATIF. On ne recalcule aucun
  // montant : Stripe fait foi sur ce qui est facturé.
  let discountCode: string | null = null
  try {
    const full = await stripe.checkout.sessions.retrieve(session.id, {
      expand: ['total_details.breakdown.discounts.discount.promotion_code'],
    })
    const discount = full.total_details?.breakdown?.discounts?.[0]?.discount
    const promo = discount?.promotion_code
    discountCode = typeof promo === 'string' ? promo : (promo?.code ?? null)
  } catch (err) {
    // Un code promo non relu ne doit pas faire échouer l'activation payée.
    console.error('org checkout: promotion code read failed:', err)
  }

  await applyOrgSubscription(orgId, subscription, session.customer as string, discountCode)

  await recordOrgPayer(orgId, session.metadata)

  // Confirmation de commande (§6) : CGV, droit de rétractation, formulaire
  // type, et confirmation de la demande d'accès immédiat (L221-13). EN
  // DERNIER, sans jamais lever.
  try {
    const owner = await orgOwnerContact(orgId)
    if (owner?.email) {
      const { data: acceptance } = await supabaseAdmin
        .from('billing_acceptances')
        .select('immediate_access_at')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      // Palier tel que `applyOrgSubscription` vient de l'enregistrer (dérivé du
      // price ID, jamais des metadata), et lien de la première facture. Une
      // lecture ratée retire seulement la ligne ou le lien, jamais l'e-mail.
      const { data: saved } = await supabaseAdmin
        .from('org_subscriptions')
        .select('tier_key')
        .eq('org_id', orgId)
        .maybeSingle()
      let invoiceUrl: string | null = null
      if (session.invoice) {
        try {
          const invoice = await stripe.invoices.retrieve(session.invoice as string)
          invoiceUrl = invoice.hosted_invoice_url ?? null
        } catch (err) {
          console.error('org welcome: invoice read failed:', err)
        }
      }
      await sendBillingMail('stripe-webhook', owner.email, subscriptionConfirmationMail({
        orgName: owner.orgName,
        amountCents: session.amount_total ?? 0,
        interval: subscription.items.data[0]?.price?.recurring?.interval === 'year' ? 'yearly' : 'monthly',
        tierKey: saved?.tier_key ?? null,
        paidAt: subscription.start_date,
        nextDueAt: subscription.current_period_end ?? null,
        immediateAccessAt: acceptance?.immediate_access_at ?? null,
        withdrawalDeadline: withdrawalDeadline(subscription.start_date),
        invoiceUrl,
        appUrl: APP_URL,
      }))
    }
  } catch (err) {
    console.error('org confirmation mail failed:', err)
  }
}

// Affiliation (B4) : qui a payé l'organisation, posé une seule fois. Le
// `.is('purchased_by', null)` double la décision pure côté base : deux
// webhooks concurrents ne peuvent pas s'écraser.
async function recordOrgPayer(orgId: string, metadata: Stripe.Metadata | null) {
  const { data: row, error: readErr } = await supabaseAdmin
    .from('org_subscriptions')
    .select('purchased_by')
    .eq('org_id', orgId)
    .maybeSingle()
  if (readErr) throw readErr
  const payer = payerToRecord(metadata, row?.purchased_by ?? null)
  if (!payer) return
  const { error } = await supabaseAdmin
    .from('org_subscriptions')
    .update({ purchased_by: payer })
    .eq('org_id', orgId)
    .is('purchased_by', null)
  if (error) throw error
}

async function handleOrgSubscriptionUpdated(subscription: Stripe.Subscription) {
  const orgId = subscription.metadata?.org_id
  if (!orgId) return
  await applyOrgSubscription(orgId, subscription, subscription.customer as string, undefined)
}

async function handleOrgSubscriptionDeleted(subscription: Stripe.Subscription) {
  const orgId = subscription.metadata?.org_id
  if (!orgId) return

  // Retour au palier gratuit. AUCUN membre n'est retiré : seule la croissance
  // de l'organisation redevient contrainte.
  //
  // Le filtre porte AUSSI sur `stripe_subscription_id` : après un cycle
  // « résiliation puis réabonnement », une livraison tardive du
  // `customer.subscription.deleted` de l'ANCIEN abonnement remettrait sinon au
  // gratuit une organisation qui vient de repayer. Aucune ligne mise à jour =
  // l'event concerne un abonnement périmé, il n'y a rien à faire.
  const { error } = await supabaseAdmin
    .from('org_subscriptions')
    .update({
      tier_key: 'free',
      max_members: FREE_TIER_MAX_MEMBERS,
      status: 'cancelled',
      current_period_end: null,
      discount_code: null,
    })
    .eq('org_id', orgId)
    .eq('stripe_subscription_id', subscription.id)
  if (error) throw error
}

async function handleOrgInvoicePaid(orgId: string, invoice: Stripe.Invoice) {
  if (!invoice.subscription) return
  const subscription = await stripe.subscriptions.retrieve(invoice.subscription as string)
  await applyOrgSubscription(orgId, subscription, invoice.customer as string, undefined)

  // Reçu à chaque prélèvement, avec le lien de résiliation (§5 mensuel, §6).
  // EN DERNIER et sans jamais lever : un email raté ne fait pas retenter Stripe.
  try {
    const owner = await orgOwnerContact(orgId)
    // La première facture (souscription) est déjà dans l'e-mail de bienvenue,
    // avec son lien : un reçu en plus ferait deux e-mails pour un seul achat.
    if (owner?.email && (invoice.amount_paid ?? 0) > 0 && invoice.billing_reason !== 'subscription_create') {
      await sendBillingMail('stripe-webhook', owner.email, receiptMail({
        orgName: owner.orgName,
        amountCents: invoice.amount_paid ?? 0,
        paidAt: invoice.status_transitions?.paid_at ?? invoice.created,
        appUrl: APP_URL,
        invoiceUrl: invoice.hosted_invoice_url,
      }))
    }
  } catch (err) {
    console.error('org receipt mail failed:', err)
  }
}

/** Nom de l'organisation et email du propriétaire, pour les emails de facturation. */
async function orgOwnerContact(orgId: string): Promise<{ email: string; orgName: string } | null> {
  const { data: org, error } = await supabaseAdmin
    .from('organizations')
    .select('name, owner_id')
    .eq('id', orgId)
    .maybeSingle()
  if (error || !org?.owner_id) return null
  const { data } = await supabaseAdmin.auth.admin.getUserById(org.owner_id)
  const email = data?.user?.email
  return email ? { email, orgName: org.name ?? '' } : null
}

async function handleOrgInvoiceFailed(orgId: string, invoice: Stripe.Invoice) {
  // Une facture SANS abonnement n'est pas un renouvellement (facture unique,
  // ajustement manuel depuis le dashboard) : elle ne dit rien de l'état de
  // l'abonnement, donc on n'écrit rien. Marquer `past_due` sur la foi d'une
  // facture hors-abonnement couperait le quota d'une org parfaitement à jour.
  if (!invoice.subscription) return

  // `past_due` : le quota retombe au palier gratuit (org_seats_allowed n'accorde
  // le quota payant que sur `status = 'active'`), sans rien supprimer. Le
  // palier (`tier_key` / `max_members`) n'est PAS touché — il doit être restauré
  // tel quel dès le paiement rattrapé.
  //
  // Filtre sur l'abonnement concerné : l'échec d'un ancien abonnement ne doit
  // pas dégrader celui, actif, qui l'a remplacé.
  const { error } = await supabaseAdmin
    .from('org_subscriptions')
    .update({ status: 'past_due' })
    .eq('org_id', orgId)
    .eq('stripe_subscription_id', invoice.subscription as string)
  if (error) throw error
}

/**
 * Traduction EXPLICITE d'un `subscription.status` Stripe en intention d'écriture.
 *
 * ⚠️ Un booléen `active | trialing` ne suffit pas : il faisait tomber TOUS les
 * autres statuts dans « résilié / gratuit », avec deux casses réelles.
 *
 * - `incomplete` : état d'un abonnement neuf entre `checkout.session.completed`
 *   et la confirmation du paiement (3-D Secure / SCA). Stripe ne repasse jamais
 *   un abonnement déjà actif dans cet état, donc il signifie toujours « jamais
 *   activé ». Écrire ici marquait un abonnement fraîchement payé comme annulé.
 *   → on n'écrit RIEN, l'event suivant porte la vérité.
 * - `past_due` / `unpaid` : carte refusée au renouvellement. Stripe garde
 *   l'abonnement vivant ~3 semaines de relances. Le palier NE DOIT PAS être
 *   effacé : il doit être restauré tel quel dès le paiement rattrapé. Le quota
 *   retombe déjà au gratuit au niveau SQL (`org_seats_allowed` n'accorde le
 *   quota payant que sur `status = 'active'`), il n'y a donc rien à dégrader
 *   ici. C'est aussi le statut qu'écrit `handleOrgInvoiceFailed` pour le même
 *   échec : les deux handlers convergent enfin au lieu de se contredire.
 * - `incomplete_expired` : le paiement initial a définitivement échoué,
 *   l'abonnement ne s'activera jamais → gratuit, comme une résiliation.
 * - `canceled`, `paused`, et TOUT statut inconnu (défaut) : branche
 *   conservatrice « gratuit ». Un futur statut Stripe atterrit ici plutôt que
 *   de ne rien faire silencieusement.
 */
type OrgSubIntent = 'active' | 'past_due' | 'skip' | 'cancelled'

function orgIntentFromStatus(status: Stripe.Subscription.Status): OrgSubIntent {
  switch (status) {
    case 'active':
    case 'trialing':
      return 'active'
    case 'past_due':
    case 'unpaid':
      return 'past_due'
    case 'incomplete':
      return 'skip'
    default:
      // canceled, paused, incomplete_expired, et tout statut futur inconnu.
      return 'cancelled'
  }
}

/**
 * Convertit un abonnement Stripe en état de facturation d'organisation.
 *
 * ⚠️ LE POINT CRITIQUE DE TOUT LE SYSTÈME. Le palier est redérivé du PRICE ID
 * porté par l'abonnement, jamais des metadata : un changement de palier fait
 * depuis le Billing Portal ne repasse pas par notre checkout, donc les
 * metadata `tier_key` posées à la souscription sont périmées. Sans cette
 * redérivation, le client paie 100 € et reste bloqué au quota de 20 membres.
 *
 * `discountCode === undefined` = « ne pas toucher au code existant » ; `null`
 * l'efface explicitement.
 */
async function applyOrgSubscription(
  orgId: string,
  subscription: Stripe.Subscription,
  customerId: string,
  discountCode: string | null | undefined,
) {
  const intent = orgIntentFromStatus(subscription.status)

  // État transitoire (`incomplete`, en attente de 3-D Secure) : ne rien écrire.
  if (intent === 'skip') return

  // ── S-5 : un event TARDIF d'un ANCIEN abonnement ne dégrade rien ──
  //
  // `handleOrgSubscriptionDeleted` filtrait déjà sur `stripe_subscription_id`,
  // avec le scénario écrit en toutes lettres : après un cycle « résiliation
  // puis réabonnement », la livraison tardive du `deleted` de l'ANCIEN
  // abonnement remettrait au gratuit une organisation qui vient de repayer.
  // Cette fonction-ci n'avait pas la garde : elle fait un `upsert` sur `org_id`
  // seul, donc un `customer.subscription.updated` tardif portant `canceled`
  // écrivait `tier_key = 'free'` sur le client qui paie. La garde avait été
  // posée sur une porte et pas sur l'autre.
  //
  // La règle est asymétrique, et c'est ce qui la rend juste :
  //   - un event qui ACTIVE fait autorité, d'où qu'il vienne. Un nouvel
  //     abonnement actif supersède le précédent, c'est la souscription elle-même.
  //   - un event qui DÉGRADE (`cancelled`, `past_due`) n'est appliqué que s'il
  //     concerne l'abonnement ACTUELLEMENT enregistré. Venant d'un autre, il
  //     parle par définition d'un abonnement abandonné.
  //
  // Un simple `.eq()` sur l'upsert ne convient pas : il empêcherait la toute
  // première écriture, quand la ligne n'a encore aucun `stripe_subscription_id`.
  //
  // ⚠️ Lecture puis écriture, donc fenêtre de concurrence théorique : deux
  // livraisons simultanées peuvent lire la même valeur. L'état converge quand
  // même — l'event actif finit toujours par être appliqué, et un event de
  // dégradation appliqué à tort est corrigé par le suivant. Verrouiller la
  // ligne coûterait plus cher que ce que ça protège.
  if (intent !== 'active') {
    const { data: current, error: readError } = await supabaseAdmin
      .from('org_subscriptions')
      .select('stripe_subscription_id')
      .eq('org_id', orgId)
      .maybeSingle()
    if (readError) {
      // Même règle que partout ailleurs dans ce fichier : une panne de lecture
      // n'est pas un « pas de ligne ». On fait retenter Stripe.
      console.error('applyOrgSubscription: current subscription read error:', readError)
      throw readError
    }
    const known = current?.stripe_subscription_id
    if (known && known !== subscription.id) {
      console.warn(
        `applyOrgSubscription: ignoring ${subscription.status} event for stale subscription on org ${orgId}`,
      )
      return
    }
  }

  const priceId = subscription.items.data[0]?.price?.id ?? ''
  // Rend le palier ET la périodicité : les deux se changent depuis le Billing
  // Portal sans repasser par notre checkout, donc les deux se redérivent du
  // price ID et jamais des metadata.
  //
  // `tierFromPriceId` est passé en court-circuit : c'est une comparaison de
  // chaînes contre les secrets, elle couvre tout le mensuel sans un seul appel
  // réseau. Ce n'est que pour un prix ANNUEL dérivé qu'on remonte au produit
  // Stripe, et l'index produit → palier est mis en cache par isolate.
  const match = await resolveTierMatch(stripe, priceId, env, tierFromPriceId)
  const tier = match?.tier

  if (intent === 'active' && !tier) {
    // Price inconnu (palier retiré côté Stripe, secret `STRIPE_ORG_PRICE_*`
    // absent ou pointant sur le mauvais projet Stripe). Écrire ici dégraderait
    // l'organisation au palier gratuit ALORS QU'ELLE PAIE.
    //
    // On THROW : un `return` comptait comme un succès du handler, donc le
    // marqueur d'idempotence était écrit et Stripe cessait de re-livrer — la
    // seule issue devenait une réparation manuelle. Le throw produit un 500 et
    // ouvre ~3 jours de retries, la fenêtre nécessaire pour corriger le secret
    // et laisser l'état se rétablir tout seul.
    //
    // L'org id et le price id sont interpolés : ni l'un ni l'autre n'est une
    // PII au sens de `_shared/alert.ts` (pas d'email, pas d'user_id), et sans
    // eux l'alerte n'est pas actionnable.
    await opsAlert(
      'stripe-webhook',
      `org ${orgId} subscription references an unknown price ${priceId || '(none)'} — tier not applied, seat quota left untouched, forcing Stripe retry`,
    )
    throw new Error(`unknown org price id: ${priceId || '(none)'}`)
  }

  const payload: Record<string, unknown> = {
    org_id: orgId,
    status: intent,
    stripe_customer_id: customerId,
    stripe_subscription_id: subscription.id,
  }

  // Omis = `ON CONFLICT DO UPDATE` laisse la valeur existante intacte. C'est le
  // cœur du cas `past_due` : palier, quota et fin de période sont PRÉSERVÉS
  // pendant les relances, pour être restaurés intacts au paiement rattrapé.
  if (intent === 'active' && match) {
    payload.tier_key = match.tier.key
    payload.max_members = match.tier.maxMembers
    payload.billing_interval = match.interval
    payload.current_period_end = new Date(subscription.current_period_end * 1000).toISOString()
    // Mig. 237 : conclusion du contrat (départ des 14 jours de rétractation,
    // L221-18) et résiliation programmée en fin de période.
    payload.started_at = new Date(subscription.start_date * 1000).toISOString()
    payload.cancel_at_period_end = subscription.cancel_at_period_end === true
  } else if (intent === 'cancelled') {
    payload.tier_key = 'free'
    payload.max_members = FREE_TIER_MAX_MEMBERS
    // La périodicité N'EST PAS remise à 'monthly' : le palier gratuit n'est pas
    // facturé, donc écrire une périodicité dessus serait inventer une
    // information. On laisse la dernière connue, comme pour `past_due`.
    payload.current_period_end = null
  }

  // Omis = `ON CONFLICT DO UPDATE` laisse la valeur existante intacte.
  if (discountCode !== undefined) payload.discount_code = discountCode

  const { error } = await supabaseAdmin
    .from('org_subscriptions')
    .upsert(payload, { onConflict: 'org_id' })
  if (error) {
    console.error('applyOrgSubscription upsert error:', error)
    throw error
  }
}
