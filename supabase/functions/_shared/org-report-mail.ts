// ═══════════════════════════════════════════════════════════════════
// Le rapport programmé (J3) : droit, agrégat des journées figées, texte.
// Module PUR : exécuté par vitest.
// ═══════════════════════════════════════════════════════════════════
//
// Les journées viennent de `org_activity_reports` (mig. 202), figées à minuit.
// L'e-mail ne porte que des COMPTES et des noms de projets : ni titre de
// tâche ni titre d'événement, l'application garde le détail.
//
// 🔴 Droit VOLONTAIREMENT plus strict que `my_report_perm` : rapport
// d'entreprise aux administrateurs ; rapport d'équipe aux administrateurs, au
// responsable et au créateur de l'équipe. Les droits accordés par fiche ou par
// rôle ne sont pas repris.

import { membershipIsActive, type MembershipState } from './org-membership.ts'
import { renderOrgMail, type OrgMail } from './org-mail-layout.ts'
import { toDigestLocale, type DigestLocale } from './org-digest-text.ts'
import type { Period } from './org-schedule.ts'

export function canReceiveReport(
  who: { userId: string; member: (MembershipState & { role: string }) | null; teamId: string | null; isLead: boolean; teamCreatedBy: string | null },
  nowMs: number,
): boolean {
  if (!who.member || !membershipIsActive(who.member, nowMs)) return false
  if (who.member.role === 'admin') return true
  return who.teamId !== null && (who.isLead || who.teamCreatedBy === who.userId)
}

export interface ReportDay {
  payload: {
    tasks?: { id: string; byId: string | null; projectId: string | null; projectName: string | null }[]
    krs?: { id: string; before: number | null; after: number }[]
    events?: unknown[]
    truncated?: boolean
  }
}

export interface ReportSummary {
  daysCovered: number
  tasks: number
  people: number
  events: number
  krsMoved: number
  projects: { id: string; name: string; done: number }[]
  truncated: boolean
}

export function summarizeReport(days: ReportDay[]): ReportSummary {
  const tasks = new Map(days.flatMap((d) => d.payload.tasks ?? []).map((t) => [t.id, t]))
  const projects = new Map<string, { id: string; name: string; done: number }>()
  for (const t of tasks.values()) {
    if (!t.projectId || !t.projectName) continue
    const p = projects.get(t.projectId) ?? { id: t.projectId, name: t.projectName, done: 0 }
    p.done++
    projects.set(t.projectId, p)
  }
  const krs = days.flatMap((d) => d.payload.krs ?? []).filter((k) => k.before !== null && k.after !== k.before)
  return {
    daysCovered: days.length,
    tasks: tasks.size,
    people: new Set([...tasks.values()].map((t) => t.byId).filter(Boolean)).size,
    events: days.reduce((n, d) => n + (d.payload.events?.length ?? 0), 0),
    krsMoved: new Set(krs.map((k) => k.id)).size,
    projects: [...projects.values()].sort((a, b) => b.done - a.done || a.name.localeCompare(b.name)).slice(0, 8),
    truncated: days.some((d) => d.payload.truncated),
  }
}

const TEXTS: Record<DigestLocale, {
  intl: string
  sep: string
  eyebrow: string
  org: string
  team: (n: string) => string
  period: (from: string, to: string) => string
  figures: string
  tasks: string
  people: string
  events: string
  krs: string
  byProject: string
  done: string
  extract: string
  partial: (n: number) => string
  cta: string
  every: { report_weekly: string; report_monthly: string }
  stop: string
}> = {
  fr: {
    intl: 'fr-FR', sep: ' : ', eyebrow: 'Cosmo · rapport programmé', org: 'Toute l\'entreprise', team: (n) => `Équipe ${n}`,
    period: (a, b) => `du ${a} au ${b}`, figures: 'En chiffres', tasks: 'Tâches terminées', people: 'Personnes qui en ont terminé',
    events: 'Événements tenus', krs: 'Résultats clés qui ont bougé', byProject: 'Tâches terminées par projet', done: 'Terminées',
    extract: 'Certaines journées sont des extraits : le total est un minimum.',
    partial: (n) => `Journées disponibles dans la période : ${n}.`, cta: 'Lire le rapport complet',
    every: { report_weekly: 'Envoyé chaque lundi à 7 h 30.', report_monthly: 'Envoyé le 1er de chaque mois à 7 h 30.' },
    stop: 'Ne plus recevoir',
  },
  en: {
    intl: 'en-GB', sep: ': ', eyebrow: 'Cosmo · scheduled report', org: 'Whole company', team: (n) => `Team ${n}`,
    period: (a, b) => `${a} to ${b}`, figures: 'In figures', tasks: 'Tasks completed', people: 'People who completed some',
    events: 'Events held', krs: 'Key results that moved', byProject: 'Completed tasks by project', done: 'Done',
    extract: 'Some days are excerpts: the total is a minimum.',
    partial: (n) => `Days available in the period: ${n}.`, cta: 'Read the full report',
    every: { report_weekly: 'Sent every Monday at 7:30.', report_monthly: 'Sent on the 1st of each month at 7:30.' },
    stop: 'Unsubscribe',
  },
  hr: {
    intl: 'hr-HR', sep: ': ', eyebrow: 'Cosmo · zakazano izvješće', org: 'Cijela tvrtka', team: (n) => `Tim ${n}`,
    period: (a, b) => `od ${a} do ${b}`, figures: 'U brojkama', tasks: 'Dovršeni zadaci', people: 'Osobe koje su ih dovršile',
    events: 'Održani događaji', krs: 'Ključni rezultati s pomakom', byProject: 'Dovršeni zadaci po projektu', done: 'Dovršeno',
    extract: 'Neki su dani izvadci: ukupan broj je najmanji mogući.',
    partial: (n) => `Dostupni dani u razdoblju: ${n}.`, cta: 'Pročitaj cijelo izvješće',
    every: { report_weekly: 'Šalje se svakog ponedjeljka u 7:30.', report_monthly: 'Šalje se 1. u mjesecu u 7:30.' },
    stop: 'Odjava',
  },
}

export interface ReportMailInput {
  orgName: string
  teamName: string | null
  kind: 'report_weekly' | 'report_monthly'
  period: Period
  summary: ReportSummary
  locale: string
  appUrl: string
  unsubscribeUrl: string
}

export function composeReport(input: ReportMailInput): OrgMail {
  const { orgName, teamName, period, summary: s, appUrl } = input
  const locale = toDigestLocale(input.locale)
  const t = TEXTS[locale]
  const day = new Intl.DateTimeFormat(t.intl, { day: 'numeric', month: 'long', timeZone: 'UTC' })
  const range = t.period(day.format(new Date(`${period.from}T00:00:00Z`)), day.format(new Date(`${period.to}T00:00:00Z`)))
  const scope = teamName ? t.team(teamName) : t.org
  const subject = `${orgName}${t.sep}${scope}, ${range}`
  const expected = (Date.parse(period.to) - Date.parse(period.from)) / 86_400_000 + 1
  const figure = (label: string, n: number) => ({ title: `${label}${t.sep}${n}` })

  return renderOrgMail({
    lang: locale,
    subject,
    eyebrow: t.eyebrow,
    title: subject,
    blocks: [{
      sections: [
        {
          heading: t.figures,
          lines: [
            figure(t.tasks, s.tasks),
            figure(t.people, s.people),
            figure(t.events, s.events),
            figure(t.krs, s.krsMoved),
            ...(s.daysCovered < expected ? [{ title: t.partial(s.daysCovered) }] : []),
            ...(s.truncated ? [{ title: t.extract }] : []),
          ],
        },
        ...(s.projects.length > 0
          ? [{
            heading: t.byProject,
            lines: s.projects.map((p) => ({
              title: p.name,
              href: `${appUrl}/entreprise/projects?project=${encodeURIComponent(p.id)}`,
              detail: `${t.done}${t.sep}${p.done}`,
            })),
          }]
          : []),
      ],
    }],
    cta: { label: t.cta, href: `${appUrl}/entreprise/reports` },
    footer: [{ text: t.every[input.kind] }, { text: t.stop, href: input.unsubscribeUrl }],
  })
}
