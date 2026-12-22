// ═══════════════════════════════════════════════════════════════════
// Quand un e-mail programmé est dû, dans le fuseau de l'organisation.
// Module PUR : exécuté par vitest (`src/org-scheduled-mail.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// La fenêtre se juge en heure LOCALE : 7 h 30 reste 7 h 30 de part et d'autre
// d'un changement d'heure. Elle reste ouverte jusqu'à midi pour rattraper un
// passage manqué ; la clé de période interdit un second envoi.

export type MailKind = 'monday' | 'report_weekly' | 'report_monthly'

export const SEND_FROM_MINUTES = 7 * 60 + 30
export const SEND_UNTIL_MINUTES = 12 * 60

export interface Period {
  /** Clé d'idempotence, unique par abonnement. */
  key: string
  /** Jours 'YYYY-MM-DD', bornes comprises. */
  from: string
  to: string
}

interface LocalNow {
  day: string
  weekday: number
  minutes: number
}

function parts(ms: number, timeZone: string): Record<string, string> {
  const opts: Intl.DateTimeFormatOptions = {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }
  let fmt: Intl.DateTimeFormat
  try {
    fmt = new Intl.DateTimeFormat('en-US', { ...opts, timeZone })
  } catch {
    fmt = new Intl.DateTimeFormat('en-US', { ...opts, timeZone: 'Europe/Paris' })
  }
  return Object.fromEntries(fmt.formatToParts(new Date(ms)).map((p) => [p.type, p.value]))
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10)
}

/** 0 = dimanche. */
export const weekdayOf = (day: string): number => new Date(`${day}T00:00:00Z`).getUTCDay()

export function localNow(ms: number, timeZone: string): LocalNow {
  const p = parts(ms, timeZone)
  const day = `${p.year}-${p.month}-${p.day}`
  return { day, weekday: weekdayOf(day), minutes: Number(p.hour) * 60 + Number(p.minute) }
}

/** L'instant du minuit local qui ouvre `day`. */
export function zonedDayStart(day: string, timeZone: string): number {
  const wall = Date.parse(`${day}T00:00:00Z`)
  const offset = (at: number) => {
    const p = parts(at, timeZone)
    return Date.parse(`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:00Z`) - at
  }
  // Deux passes : la seconde corrige un changement d'heure entre les deux.
  const first = wall - offset(wall)
  return wall - offset(first)
}

/**
 * L'instant où la fenêtre du jour s'est ouverte (7 h 30 local). Exact : aucun
 * changement d'heure ne tombe entre 7 h 30 et midi.
 */
export function windowOpenedAt(ms: number, timeZone: string): number {
  const minutes = localNow(ms, timeZone).minutes
  return Math.floor(ms / 60_000) * 60_000 - (minutes - SEND_FROM_MINUTES) * 60_000
}

/** La période à envoyer MAINTENANT, ou `null`. */
export function duePeriod(kind: MailKind, ms: number, timeZone: string): Period | null {
  const now = localNow(ms, timeZone)
  if (now.minutes < SEND_FROM_MINUTES || now.minutes >= SEND_UNTIL_MINUTES) return null
  if (kind === 'report_monthly') {
    if (!now.day.endsWith('-01')) return null
    const to = addDays(now.day, -1)
    return { key: `M:${to.slice(0, 7)}`, from: `${to.slice(0, 7)}-01`, to }
  }
  if (now.weekday !== 1) return null
  const from = addDays(now.day, -7)
  return { key: `W:${from}`, from, to: addDays(now.day, -1) }
}
