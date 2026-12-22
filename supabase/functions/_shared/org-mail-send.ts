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
