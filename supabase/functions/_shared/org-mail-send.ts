// ═══════════════════════════════════════════════════════════════════
// Envoyer un e-mail une seule fois.
// Module PUR : exécuté par vitest (`src/org-scheduled-mail.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// 🔴 Un appel au fournisseur qui n'a pas répondu (délai, coupure) a pu être
// accepté : on ne rend PAS la réservation. La clé `Idempotency-Key` (gardée
// 24 heures par Resend) couvre le cas où un même envoi est retenté.

import { duePeriod, localNow, SEND_UNTIL_MINUTES, windowOpenedAt, type MailKind, type Period } from './org-schedule.ts'

/** Clé d'un envoi programmé : une par abonnement et par période. */
export const scheduledMailKey = (subscriptionId: string, periodKey: string): string => `${subscriptionId}:${periodKey}`

/** Clé d'un résumé de notifications : le même lot vers la même personne. */
export async function digestMailKey(orgId: string, userId: string, notificationIds: string[]): Promise<string> {
  const source = [orgId, userId, ...[...notificationIds].sort()].join('|')
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source))
  return `org-digest:${[...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

/** Attente avant de retenter un envoi que le fournisseur traite encore. */
const IN_FLIGHT_RETRY_MS = 3000

/**
 * Envoie un résumé. Resend rend deux 409 pour une clé d'idempotence :
 *   · `invalid_idempotent_request` : cette clé a DÉJÀ servi, avec un autre
 *     contenu (tâche renommée depuis). Le courriel est parti : le noter, sinon
 *     il repart quand la clé expire, 24 heures plus tard ;
 *   · `concurrent_idempotent_requests` : le même envoi est en cours. On ne sait
 *     pas encore : retenter une fois, puis laisser le passage suivant juger.
 * Tout autre refus, 409 compris, est un échec. Le corps du refus se lit ici et
 * n'en sort pas : l'appelant ne reçoit qu'une des trois issues.
 */
export async function sendDigest(
  post: () => Promise<Response>,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
): Promise<'sent' | 'already_sent' | 'failed'> {
  let answer = await post()
  let conflict = await conflictName(answer)
  if (conflict === 'concurrent_idempotent_requests') {
    await wait(IN_FLIGHT_RETRY_MS)
    answer = await post()
    conflict = await conflictName(answer)
  }
  if (answer.ok) return 'sent'
  return conflict === 'invalid_idempotent_request' ? 'already_sent' : 'failed'
}

async function conflictName(answer: Response): Promise<unknown> {
  if (answer.status !== 409) return null
  const body = (await answer.json().catch(() => null)) as { name?: unknown } | null
  return body?.name
}

export interface SendSteps<M> {
  /** Compose le message ; `null` : pas le droit, ou rien à dire. */
  prepare: () => Promise<M | null>
  send: (mail: M) => Promise<{ ok: boolean; status: number }>
  /** Rend la réservation : le passage suivant retentera. */
  release: () => PromiseLike<unknown>
  markSent: () => PromiseLike<unknown>
  markSkipped: () => PromiseLike<unknown>
}

/** La période est déjà réservée quand on arrive ici. */
export async function sendClaimed<M>(steps: SendSteps<M>): Promise<'sent' | 'skipped' | 'failed'> {
  let mail: M | null
  try {
    mail = await steps.prepare()
  } catch {
    // Rien n'est parti.
    await steps.release()
    return 'failed'
  }
  if (mail === null) {
    await steps.markSkipped()
    return 'skipped'
  }
  let answer: { ok: boolean; status: number }
  try {
    answer = await steps.send(mail)
  } catch {
    // Issue inconnue : perdre cet envoi plutôt que d'en faire deux.
    return 'failed'
  }
  if (!answer.ok) {
    // 409 : la clé a déjà servi, ou sert en ce moment. Tout autre refus est net.
    if (answer.status !== 409) await steps.release()
    return 'failed'
  }
  await steps.markSent()
  return 'sent'
}

export interface Due<S> {
  sub: S
  period: Period
  timeZone: string
}

export const claimKey = (subscriptionId: string, periodKey: string): string => `${subscriptionId} ${periodKey}`

/**
 * Les abonnements à servir maintenant. Un abonnement posé après l'ouverture de
 * la fenêtre attend la période suivante : le couper puis le remettre le matin
 * même ne renvoie rien.
 */
export function dueSubscriptions<S extends { id: string; kind: MailKind; created_at: string }>(
  subs: S[],
  claimed: Set<string>,
  nowMs: number,
  timeZoneOf: (sub: S) => string,
): Due<S>[] {
  return subs.flatMap((sub) => {
    const timeZone = timeZoneOf(sub)
    const period = duePeriod(sub.kind, nowMs, timeZone)
    if (!period || claimed.has(claimKey(sub.id, period.key))) return []
    if (!(Date.parse(sub.created_at) < windowOpenedAt(nowMs, timeZone))) return []
    return [{ sub, period, timeZone }]
  })
}

/** Ordre tiré au sort : au-delà du plafond d'un passage, personne n'est toujours dernier. */
export function shuffled<T>(list: T[], random: () => number = Math.random): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Dernier passage de la fenêtre (un passage toutes les 30 minutes). */
export const windowClosing = (nowMs: number, timeZone: string): boolean =>
  localNow(nowMs, timeZone).minutes >= SEND_UNTIL_MINUTES - 30
