// ═══════════════════════════════════════════════════════════════════
// Le point du lundi d'un administrateur : chiffres, puis texte (K1).
// Module PUR : exécuté par vitest (`src/org-scheduled-mail.guard.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// 🔴 Les règles de chiffres sont celles de l'application, recopiées parce
// qu'une Edge Function ne peut pas importer `src/` : « projet à risque »
// (`project-risk.helpers.ts`), charge sur 35 h (`my-work.helpers.ts`), « À
// décider » (lot 4). Le témoin compare les deux côtés.
//
// Réservé aux administrateurs ACTIFS : eux lisent tous les projets.

import { addDays, zonedDayStart, type Period } from './org-schedule.ts'
import { renderOrgMail, type OrgMail, type OrgMailSection } from './org-mail-layout.ts'
import { projectUrl, taskUrl, toDigestLocale, type DigestLocale } from './org-digest-text.ts'

export interface MondayTask {
  id: string
  name: string
  project_id: string
  status: string
  completed: boolean
  completed_at: string | null
  deadline: string | null
  estimated_time: number | null
  assignee_ids: string[]
  validator_id: string | null
}

export interface MondayProject {
  id: string
  name: string
  status: string
  health: string | null
  due_date: string | null
  health_updated_at: string | null
}

export interface MondayData {
  /** Projets ni archivés ni modèles. */
  projects: MondayProject[]
  /** Tâches hors corbeille de ces projets : ouvertes, et terminées depuis 14 jours. */
  tasks: MondayTask[]
  dependencies: { task_id: string; depends_on_id: string }[]
  members: { userId: string; name: string }[]
  joinRequests: { id: string; name: string | null }[]
  /** Mentions non lues du destinataire. */
  mentions: { taskId: string; actorName: string | null }[]
}

export const WEEK_CAPACITY_MINUTES = 35 * 60
export const loadPercent = (minutes: number) => Math.round((minutes / WEEK_CAPACITY_MINUTES) * 100)

export function isProjectAtRisk(
  p: Pick<MondayProject, 'health' | 'due_date' | 'status'>,
  counts: { open: number; overdue: number },
  today: string,
): boolean {
  return (
    counts.overdue >= 2
    || (counts.open >= 5 && counts.overdue / counts.open >= 0.2)
    || (p.status !== 'done' && !!p.due_date && p.due_date < today)
    || p.health === 'at_risk'
    || p.health === 'off_track'
  )
}

/** Retards et sept jours, aujourd'hui compris. */
export function weekMinutes(open: Pick<MondayTask, 'deadline' | 'estimated_time'>[], today: string): number {
  const end = addDays(today, 6)
  return open.reduce((sum, t) => sum + (t.deadline && t.deadline <= end ? t.estimated_time ?? 0 : 0), 0)
}

export interface Decision {
  kind: 'blocking' | 'review' | 'join' | 'mention'
  label: string
  task: { id: string; name: string } | null
  count: number
}

export interface MondaySummary {
  done: number
  doneBefore: number
  healthChanges: number
  decisions: Decision[]
  atRisk: { id: string; name: string; offTrack: boolean }[]
  onTrack: number
  overloaded: { name: string; percent: number }[]
}

export function summarizeMonday(userId: string, d: MondayData, period: Period, today: string, timeZone: string): MondaySummary {
  const between = (iso: string | null, from: string, to: string) => {
    const at = iso ? Date.parse(iso) : NaN
    return at >= zonedDayStart(from, timeZone) && at < zonedDayStart(addDays(to, 1), timeZone)
  }
  const projectIds = new Set(d.projects.map((p) => p.id))
  const tasks = d.tasks.filter((t) => projectIds.has(t.project_id))
  const open = tasks.filter((t) => !t.completed)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const done = (from: string, to: string) => tasks.filter((t) => t.completed && between(t.completed_at, from, to)).length

  const decisions: Decision[] = []
  for (const t of open) {
    if (t.status !== 'review' && t.assignee_ids.includes(userId)) {
      const waiting = d.dependencies.filter((x) => {
        const w = x.depends_on_id === t.id ? byId.get(x.task_id) : undefined
        return !!w && !w.completed && !w.assignee_ids.includes(userId)
      }).length
      if (waiting > 0) decisions.push({ kind: 'blocking', label: t.name, task: t, count: waiting })
    }
  }
  for (const t of open) {
    if (t.status === 'review' && t.validator_id === userId) decisions.push({ kind: 'review', label: t.name, task: t, count: 1 })
  }
  for (const r of d.joinRequests) decisions.push({ kind: 'join', label: r.name ?? '', task: null, count: 1 })
  const mentioned = new Set<string>()
  for (const m of d.mentions) {
    const t = byId.get(m.taskId)
    if (!t || mentioned.has(t.id)) continue
    mentioned.add(t.id)
    decisions.push({ kind: 'mention', label: t.name, task: t, count: 1 })
  }

  const risky: MondaySummary['atRisk'] = []
  let onTrack = 0
  for (const p of d.projects) {
    const mine = open.filter((t) => t.project_id === p.id)
    const counts = { open: mine.length, overdue: mine.filter((t) => !!t.deadline && t.deadline < today).length }
    if (isProjectAtRisk(p, counts, today)) risky.push({ id: p.id, name: p.name, offTrack: p.health === 'off_track' })
    else if (p.status !== 'done') onTrack++
  }
  risky.sort((a, b) => Number(b.offTrack) - Number(a.offTrack) || a.name.localeCompare(b.name))

  const overloaded = d.members
    .map((m) => ({ name: m.name, percent: loadPercent(weekMinutes(open.filter((t) => t.assignee_ids.includes(m.userId)), today)) }))
    .filter((m) => m.percent > 100)
    .sort((a, b) => b.percent - a.percent)

  return {
    done: done(period.from, period.to),
    doneBefore: done(addDays(period.from, -7), addDays(period.from, -1)),
    healthChanges: d.projects.filter((p) => between(p.health_updated_at, period.from, period.to)).length,
    decisions,
    atRisk: risky,
    onTrack,
    overloaded,
  }
}

// ─── Texte ──────────────────────────────────────────────────────────

interface Forms {
  one: string
  few?: string
  other: string
}

function plural(locale: DigestLocale, n: number, f: Forms): string {
  const k = new Intl.PluralRules(locale).select(n)
  return (k === 'one' ? f.one : k === 'few' ? f.few ?? f.other : f.other).replace('#', String(n))
}

const TEXTS = {
  fr: {
    sep: ' : ',
    eyebrow: 'Cosmo · le point du lundi',
    lastWeek: 'La semaine passée',
    done: { one: '# tâche terminée', other: '# tâches terminées' },
    more: (n: number) => `${n} de plus que la précédente`,
    less: (n: number) => `${n} de moins que la précédente`,
    same: 'autant que la précédente',
    health: { one: '# projet a changé d\'état', other: '# projets ont changé d\'état' },
    decide: 'À décider',
    nothing: 'Aucune décision en attente.',
    blocking: (n: number) => plural('fr', n, { one: 'Retient # tâche', other: 'Retient # tâches' }),
    review: 'À valider',
    mention: 'Vous avez été mentionné',
    join: (name: string) => (name ? `Demande d'adhésion de ${name}` : 'Demande d\'adhésion'),
    unblock: 'Débloquer',
    validate: 'Valider',
    reply: 'Répondre',
    answer: 'Traiter',
    projects: 'Projets',
    offTrack: 'En danger',
    atRisk: 'À surveiller',
    onTrack: { one: '# autre projet', other: '# autres projets' },
    holds: 'Tient',
    hold: 'Tiennent',
    thisWeek: 'Cette semaine',
    over: (name: string, p: number) => `${name} est à ${p} % de sa capacité de 35 h`,
    cta: 'Ouvrir Cosmo',
    subjectDecisions: { one: '# décision vous attend', other: '# décisions vous attendent' },
    slipping: (name: string) => `${name} dérape`,
    calm: 'le point du lundi',
    every: 'Envoyé chaque lundi à 7 h 30. Vous recevez ce message parce que vous l\'avez activé.',
    stop: 'Ne plus recevoir',
  },
  en: {
    sep: ': ',
    eyebrow: 'Cosmo · Monday brief',
    lastWeek: 'Last week',
    done: { one: '# task completed', other: '# tasks completed' },
    more: (n: number) => `${n} more than the week before`,
    less: (n: number) => `${n} fewer than the week before`,
    same: 'as many as the week before',
    health: { one: '# project changed status', other: '# projects changed status' },
    decide: 'To decide',
    nothing: 'No pending decision.',
    blocking: (n: number) => plural('en', n, { one: 'Holding up # task', other: 'Holding up # tasks' }),
    review: 'Waiting for approval',
    mention: 'You were mentioned',
    join: (name: string) => (name ? `Join request from ${name}` : 'Join request'),
    unblock: 'Unblock',
    validate: 'Review',
    reply: 'Reply',
    answer: 'Handle',
    projects: 'Projects',
    offTrack: 'Off track',
    atRisk: 'Watch',
    onTrack: { one: '# other project', other: '# other projects' },
    holds: 'On track',
    hold: 'On track',
    thisWeek: 'This week',
    over: (name: string, p: number) => `${name} is at ${p}% of a 35 h week`,
    cta: 'Open Cosmo',
    subjectDecisions: { one: '# decision is waiting for you', other: '# decisions are waiting for you' },
    slipping: (name: string) => `${name} is slipping`,
    calm: 'your Monday brief',
    every: 'Sent every Monday at 7:30. You receive this message because you turned it on.',
    stop: 'Unsubscribe',
  },
  hr: {
    sep: ': ',
    eyebrow: 'Cosmo · pregled ponedjeljkom',
    lastWeek: 'Prošli tjedan',
    done: { one: '# zadatak dovršen', few: '# zadatka dovršena', other: '# zadataka dovršeno' },
    more: (n: number) => `${n} više nego tjedan prije`,
    less: (n: number) => `${n} manje nego tjedan prije`,
    same: 'jednako kao tjedan prije',
    health: { one: '# projekt promijenio je stanje', few: '# projekta promijenila su stanje', other: '# projekata promijenilo je stanje' },
    decide: 'Za odlučiti',
    nothing: 'Nema odluka na čekanju.',
    blocking: (n: number) => plural('hr', n, { one: 'Zadržava # zadatak', few: 'Zadržava # zadatka', other: 'Zadržava # zadataka' }),
    review: 'Čeka odobrenje',
    mention: 'Netko vas je spomenuo',
    join: (name: string) => (name ? `Zahtjev za pridruživanje: ${name}` : 'Zahtjev za pridruživanje'),
    unblock: 'Odblokiraj',
    validate: 'Odobri',
    reply: 'Odgovori',
    answer: 'Riješi',
    projects: 'Projekti',
    offTrack: 'Ugrožen',
    atRisk: 'Pratiti',
    onTrack: { one: '# drugi projekt', few: '# druga projekta', other: '# drugih projekata' },
    holds: 'Na putu',
    hold: 'Na putu',
    thisWeek: 'Ovaj tjedan',
    over: (name: string, p: number) => `${name}: ${p} % kapaciteta od 35 h`,
    cta: 'Otvori Cosmo',
    subjectDecisions: { one: '# odluka vas čeka', few: '# odluke vas čekaju', other: '# odluka vas čeka' },
    slipping: (name: string) => `${name} kasni`,
    calm: 'pregled ponedjeljkom',
    every: 'Šalje se svakog ponedjeljka u 7:30. Primate je jer ste je uključili.',
    stop: 'Odjava',
  },
}

export const MAX_LINES = 8

export interface MondayMailInput {
  orgName: string
  summary: MondaySummary
  locale: string
  appUrl: string
  unsubscribeUrl: string
}

export function composeMonday(input: MondayMailInput): OrgMail {
  const { orgName, summary: s, appUrl } = input
  const locale = toDigestLocale(input.locale)
  const t = TEXTS[locale]
  const delta = s.done - s.doneBefore
  const compare = delta > 0 ? t.more(delta) : delta < 0 ? t.less(-delta) : t.same

  const week: OrgMailSection = {
    heading: t.lastWeek,
    lines: [
      { title: `${plural(locale, s.done, t.done)}, ${compare}.` },
      ...(s.healthChanges > 0 ? [{ title: `${plural(locale, s.healthChanges, t.health)}.` }] : []),
    ],
  }
  const actions = { blocking: t.unblock, review: t.validate, mention: t.reply, join: t.answer }
  const decide: OrgMailSection = {
    heading: t.decide,
    lines: s.decisions.length === 0
      ? [{ title: t.nothing }]
      : s.decisions.slice(0, MAX_LINES).map((d) => {
        const href = d.task ? taskUrl(appUrl, d.task.id) : `${appUrl}/entreprise`
        const detail = d.kind === 'blocking' ? t.blocking(d.count) : d.kind === 'review' ? t.review : d.kind === 'mention' ? t.mention : undefined
        return { title: d.kind === 'join' ? t.join(d.label) : d.label, detail, href, action: { label: actions[d.kind], href } }
      }),
  }
  const shownRisk = s.atRisk.slice(0, MAX_LINES)
  const rest = s.atRisk.length - shownRisk.length
  const projects: OrgMailSection = {
    heading: t.projects,
    headingHref: `${appUrl}/entreprise/projects`,
    lines: [
      ...shownRisk.map((p) => ({
        title: p.name,
        href: projectUrl(appUrl, p.id),
        status: p.offTrack ? { label: t.offTrack, tone: 'bad' as const } : { label: t.atRisk, tone: 'warn' as const },
      })),
      ...(rest > 0 ? [{ title: `+${rest}`, href: `${appUrl}/entreprise/projects`, status: { label: t.atRisk, tone: 'warn' as const } }] : []),
      ...(s.onTrack > 0 ? [{ title: plural(locale, s.onTrack, t.onTrack), status: { label: s.onTrack > 1 ? t.hold : t.holds, tone: 'good' as const } }] : []),
    ],
  }
  const load: OrgMailSection = {
    heading: t.thisWeek,
    lines: s.overloaded.slice(0, MAX_LINES).map((m) => ({ title: t.over(m.name, m.percent) })),
  }

  const headlines = [
    s.decisions.length > 0 ? plural(locale, s.decisions.length, t.subjectDecisions) : null,
    s.atRisk[0] ? t.slipping(s.atRisk[0].name) : null,
  ].filter(Boolean)
  const subject = `${orgName}${t.sep}${headlines.join(', ') || t.calm}`

  return renderOrgMail({
    lang: locale,
    subject,
    eyebrow: t.eyebrow,
    title: subject,
    blocks: [{ sections: [week, decide, projects, load].filter((x) => x.lines.length > 0) }],
    cta: { label: t.cta, href: `${appUrl}/entreprise` },
    footer: [{ text: t.every }, { text: t.stop, href: input.unsubscribeUrl }],
  })
}
