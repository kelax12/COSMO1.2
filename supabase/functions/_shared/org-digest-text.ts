// ═══════════════════════════════════════════════════════════════════
// Composition du courriel `org-digest`, dans la LANGUE et le FUSEAU réglés
// par l'organisation (mig. 195, `hr` admis par la mig. 263). Module PUR :
// testé par vitest (`src/org-digest-mail.test.ts`).
// ═══════════════════════════════════════════════════════════════════
//
// Deux familles : « Attend votre réponse » (mention, validation demandée),
// puis « Pour information », regroupé par projet, une ligne par tâche.
//
// 🔴 Un `task` ou un `project` n'arrive ici QUE si le destinataire peut le
// lire (`org-mail-access.ts`). Absent : libellé générique, aucun lien.
//
// Une table par locale (`TEXTS`) : ajouter une langue, c'est ajouter une
// entrée. Valeur inconnue : français et Europe/Paris.

import { oneLine, renderOrgMail, type OrgMail, type OrgMailLine, type OrgMailSection } from './org-mail-layout.ts'

export const DIGEST_LOCALES = ['fr', 'en', 'hr'] as const
export type DigestLocale = (typeof DIGEST_LOCALES)[number]

export function toDigestLocale(value: string | null | undefined): DigestLocale {
  return (DIGEST_LOCALES as readonly string[]).includes(value ?? '') ? (value as DigestLocale) : 'fr'
}

type PluralForm = 'one' | 'few' | 'other'

interface DigestTexts {
  intl: string
  sep: string
  quote: (s: string) => string
  /** Ce qui est arrivé à un objet NOMMÉ. */
  events: Record<string, string>
  /** La même chose sans rien nommer. */
  generic: Record<string, string>
  statusTo: (status: string) => string
  statuses: Record<string, string>
  offTrack: string
  validationAsked: (who: string | null) => string
  mentioned: (who: string | null) => string
  assigned: (who: string | null, what: string) => string
  by: (names: string) => string
  and: string
  waiting: string
  info: string
  others: string
  validate: string
  reply: string
  more: (n: number) => string
  dailySubject: (orgName: string, count: number, form: PluralForm) => string
  waitingSubject: (count: number, form: PluralForm) => string
  seeAll: string
  footer: string
}

const TEXTS: Record<DigestLocale, DigestTexts> = {
  fr: {
    intl: 'fr-FR',
    sep: ' : ',
    quote: (s) => `« ${s} »`,
    events: {
      task_assigned: 'Vous a été confiée',
      mention: 'Vous avez été mentionné',
      task_overdue: 'En retard',
      comment: 'Nouveau commentaire',
      status_changed: 'Changement de statut',
      unblocked: 'N\'attend plus rien',
      project_at_risk: 'Signalé à risque',
      project_archived: 'Projet archivé',
      automation: 'Règle automatique déclenchée',
      project_assigned: 'Projet confié',
      _default: 'Du nouveau',
    },
    generic: {
      task_assigned: 'Une tâche vous a été confiée',
      mention: 'Vous avez été mentionné',
      task_overdue: 'Une tâche est en retard',
      comment: 'Nouveau commentaire',
      status_changed: 'Changement de statut',
      unblocked: 'Une tâche n\'attend plus rien',
      project_at_risk: 'Un projet est signalé à risque',
      project_archived: 'Un projet a été archivé',
      kr_due: 'Résultat clé bientôt à échéance',
      event_scheduled: 'Créneau ajouté à votre agenda',
      role_changed: 'Votre rôle ou vos droits ont changé',
      automation: 'Règle automatique déclenchée',
      project_assigned: 'Un projet vous a été confié',
      org_removed: 'Vous ne faites plus partie de cette organisation',
      _default: 'Notification',
    },
    statusTo: (s) => `Statut : ${s}`,
    statuses: { todo: 'À faire', in_progress: 'En cours', review: 'En relecture', blocked: 'Bloquée', done: 'Terminée' },
    offTrack: 'Signalé en difficulté',
    validationAsked: (who) => (who ? `${who} demande votre validation` : 'Une validation vous est demandée'),
    mentioned: (who) => (who ? `${who} vous a mentionné` : 'Vous avez été mentionné'),
    assigned: (who, what) => (who ? `${who} vous a confié ${what}` : `${what} vous a été confiée`),
    by: (n) => `Par ${n}`,
    and: ' et ',
    waiting: 'Attend votre réponse',
    info: 'Pour information',
    others: 'Autres',
    validate: 'Valider',
    reply: 'Répondre',
    more: (n) => `${n} de plus dans l'application`,
    dailySubject: (org, n) => `Votre résumé ${org} : ${n} notification(s) non lue(s)`,
    waitingSubject: (n) => `${n} demandes attendent votre réponse`,
    seeAll: 'Tout voir',
    footer: 'Vous recevez ce message parce que vous l\'avez choisi dans les préférences de notification de l\'organisation.',
  },
  en: {
    intl: 'en-GB',
    sep: ': ',
    quote: (s) => `“${s}”`,
    events: {
      task_assigned: 'Assigned to you',
      mention: 'You were mentioned',
      task_overdue: 'Overdue',
      comment: 'New comment',
      status_changed: 'Status changed',
      unblocked: 'No longer waiting',
      project_at_risk: 'Flagged at risk',
      project_archived: 'Project archived',
      automation: 'Automation rule triggered',
      project_assigned: 'Project assigned to you',
      _default: 'Update',
    },
    generic: {
      task_assigned: 'A task was assigned to you',
      mention: 'You were mentioned',
      task_overdue: 'A task is overdue',
      comment: 'New comment',
      status_changed: 'Status changed',
      unblocked: 'A task is no longer waiting',
      project_at_risk: 'A project was flagged at risk',
      project_archived: 'A project was archived',
      kr_due: 'Key result due soon',
      event_scheduled: 'Slot added to your calendar',
      role_changed: 'Your role or permissions changed',
      automation: 'Automation rule triggered',
      project_assigned: 'A project was assigned to you',
      org_removed: 'You are no longer a member of this organisation',
      _default: 'Notification',
    },
    statusTo: (s) => `Status: ${s}`,
    statuses: { todo: 'To do', in_progress: 'In progress', review: 'In review', blocked: 'Blocked', done: 'Done' },
    offTrack: 'Flagged off track',
    validationAsked: (who) => (who ? `${who} asks for your approval` : 'Your approval is requested'),
    mentioned: (who) => (who ? `${who} mentioned you` : 'You were mentioned'),
    assigned: (who, what) => (who ? `${who} assigned you ${what}` : `${what} was assigned to you`),
    by: (n) => `By ${n}`,
    and: ' and ',
    waiting: 'Waiting for your reply',
    info: 'For your information',
    others: 'Other',
    validate: 'Review',
    reply: 'Reply',
    more: (n) => `${n} more in the app`,
    dailySubject: (org, n) => `Your ${org} summary: ${n} unread notification(s)`,
    waitingSubject: (n) => `${n} requests are waiting for your reply`,
    seeAll: 'See everything',
    footer: 'You receive this message because you chose it in the organisation notification preferences.',
  },
  hr: {
    intl: 'hr-HR',
    sep: ': ',
    quote: (s) => `„${s}“`,
    events: {
      task_assigned: 'Dodijeljeno vama',
      mention: 'Netko vas je spomenuo',
      task_overdue: 'Kasni',
      comment: 'Novi komentar',
      status_changed: 'Promjena statusa',
      unblocked: 'Više ništa ne čeka',
      project_at_risk: 'Označen kao rizičan',
      project_archived: 'Projekt je arhiviran',
      automation: 'Pokrenuto automatsko pravilo',
      project_assigned: 'Projekt vam je dodijeljen',
      _default: 'Novost',
    },
    generic: {
      task_assigned: 'Dodijeljen vam je zadatak',
      mention: 'Netko vas je spomenuo',
      task_overdue: 'Zadatak kasni',
      comment: 'Novi komentar',
      status_changed: 'Promjena statusa',
      unblocked: 'Zadatak više ništa ne čeka',
      project_at_risk: 'Projekt je označen kao rizičan',
      project_archived: 'Projekt je arhiviran',
      kr_due: 'Ključnom rezultatu uskoro ističe rok',
      event_scheduled: 'Termin je dodan u vaš kalendar',
      role_changed: 'Vaša uloga ili prava su se promijenili',
      automation: 'Pokrenuto automatsko pravilo',
      project_assigned: 'Dodijeljen vam je projekt',
      org_removed: 'Više niste član ove organizacije',
      _default: 'Obavijest',
    },
    statusTo: (s) => `Status: ${s}`,
    statuses: { todo: 'Za napraviti', in_progress: 'U tijeku', review: 'Na pregledu', blocked: 'Blokiran', done: 'Dovršen' },
    offTrack: 'Označen kao u poteškoćama',
    validationAsked: (who) => (who ? `${who} traži vaše odobrenje` : 'Traži se vaše odobrenje'),
    mentioned: (who) => (who ? `${who} vas spominje` : 'Netko vas je spomenuo'),
    assigned: (who, what) => (who ? `${who} vam dodjeljuje zadatak ${what}` : `Dodijeljen vam je zadatak ${what}`),
    by: (n) => `Od: ${n}`,
    and: ' i ',
    waiting: 'Čeka vaš odgovor',
    info: 'Za vašu informaciju',
    others: 'Ostalo',
    validate: 'Odobri',
    reply: 'Odgovori',
    more: (n) => `Još ${n} u aplikaciji`,
    dailySubject: (org, n, form) => {
      const tail = { one: 'nepročitana obavijest', few: 'nepročitane obavijesti', other: 'nepročitanih obavijesti' }[form]
      return `Vaš sažetak za ${org}: ${n} ${tail}`
    },
    waitingSubject: (n, form) => {
      const tail = { one: 'zahtjev čeka', few: 'zahtjeva čekaju', other: 'zahtjeva čeka' }[form]
      return `${n} ${tail} vaš odgovor`
    },
    seeAll: 'Prikaži sve',
    footer: 'Ovu poruku primate jer ste je odabrali u postavkama obavijesti organizacije.',
  },
}

export interface Named {
  id: string
  name: string
}

export interface DigestItem {
  kind: string
  actorName: string | null
  createdAt: string
  task: Named | null
  project: Named | null
  /** `meta.to` d'un changement de statut. */
  statusTo: string | null
  /** `meta.health` d'un projet signalé. */
  health: string | null
  /** La tâche est en relecture et le destinataire est son validateur. */
  needsValidation: boolean
}

export interface DigestInput {
  mode: 'hourly' | 'daily'
  orgName: string
  items: DigestItem[]
  locale: DigestLocale
  timeZone: string
  appUrl: string
}

export const taskUrl = (appUrl: string, id: string) => `${appUrl}/entreprise/tasks?task=${encodeURIComponent(id)}`
export const projectUrl = (appUrl: string, id: string) => `${appUrl}/entreprise/projects?project=${encodeURIComponent(id)}`

/** Où mène une ligne sans objet nommé. */
function fallbackUrl(appUrl: string, kind: string): string {
  if (kind === 'kr_due') return `${appUrl}/entreprise/okr`
  if (kind === 'event_scheduled') return `${appUrl}/agenda`
  return `${appUrl}/entreprise`
}

/** Heure de l'évènement, dans le fuseau de l'organisation. Fuseau invalide : Europe/Paris. */
export function digestTime(iso: string, locale: DigestLocale, timeZone: string): string {
  const opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }
  const intl = TEXTS[locale].intl
  try {
    return new Intl.DateTimeFormat(intl, { ...opts, timeZone }).format(new Date(iso))
  } catch {
    return new Intl.DateTimeFormat(intl, { ...opts, timeZone: 'Europe/Paris' }).format(new Date(iso))
  }
}

function pluralForm(locale: DigestLocale, count: number): PluralForm {
  const f = new Intl.PluralRules(TEXTS[locale].intl).select(count)
  return f === 'one' || f === 'few' ? f : 'other'
}

export const isAction = (i: DigestItem): boolean => !!i.task && (i.needsValidation || i.kind === 'mention')

const latest = (items: DigestItem[]): string => items.reduce((max, i) => (i.createdAt > max ? i.createdAt : max), '')

function names(items: DigestItem[], t: DigestTexts): string | null {
  const all = [...new Set(items.map((i) => i.actorName).filter((n): n is string => !!n))]
  if (all.length < 2) return all[0] ?? null
  return `${all.slice(0, -1).join(', ')}${t.and}${all[all.length - 1]}`
}

function groupBy<T>(list: T[], key: (x: T) => string): T[][] {
  const map = new Map<string, T[]>()
  for (const x of list) {
    const k = key(x)
    const arr = map.get(k)
    if (arr) arr.push(x)
    else map.set(k, [x])
  }
  return [...map.values()]
}

/** Ce qui s'est passé sur une tâche ou un projet nommé, sans répétition. */
function eventLabel(i: DigestItem, t: DigestTexts): string {
  if (i.kind === 'status_changed' && i.statusTo && t.statuses[i.statusTo]) return t.statusTo(t.statuses[i.statusTo])
  if (i.kind === 'project_at_risk' && i.health === 'off_track') return t.offTrack
  return t.events[i.kind] ?? t.events._default
}

function events(items: DigestItem[], t: DigestTexts): string {
  return groupBy(items, (i) => eventLabel(i, t))
    .map((g) => (g.length > 1 ? `${eventLabel(g[0], t)} (×${g.length})` : eventLabel(g[0], t)))
    .join(', ')
}

function actionLines(items: DigestItem[], input: DigestInput): OrgMailLine[] {
  const { locale, timeZone, appUrl } = input
  const t = TEXTS[locale]
  return groupBy(items, (i) => `${i.needsValidation ? 'v' : 'm'}:${i.task!.id}`).map((g) => {
    const first = g[0]
    const href = taskUrl(appUrl, first.task!.id)
    const who = names(g, t)
    return {
      title: first.needsValidation ? t.validationAsked(who) : t.mentioned(who),
      href,
      detail: [first.task!.name, first.project?.name, digestTime(latest(g), locale, timeZone)].filter(Boolean).join(' · '),
      action: { label: first.needsValidation ? t.validate : t.reply, href },
    }
  })
}

/** Une ligne par tâche (ou par projet, ou par type quand rien n'est nommable). */
function infoLine(g: DigestItem[], input: DigestInput): OrgMailLine {
  const { locale, timeZone, appUrl } = input
  const t = TEXTS[locale]
  const first = g[0]
  const time = digestTime(latest(g), locale, timeZone)
  const who = names(g, t)
  const detail = [events(g, t), who ? t.by(who) : null, time].filter(Boolean).join(' · ')
  if (first.task) return { title: first.task.name, href: taskUrl(appUrl, first.task.id), detail }
  if (first.project) {
    return { title: first.project.name, href: projectUrl(appUrl, first.project.id), detail }
  }
  const label = t.generic[first.kind] ?? t.generic._default
  return {
    title: g.length > 1 ? `${label} (×${g.length})` : label,
    href: fallbackUrl(appUrl, first.kind),
    detail: [who ? t.by(who) : null, time].filter(Boolean).join(' · '),
  }
}

/** Au-delà, le courriel renvoie vers l'application. */
export const MAX_INFO_LINES = 30

function infoSections(items: DigestItem[], input: DigestInput): OrgMailSection[] {
  const t = TEXTS[input.locale]
  const lineKey = (i: DigestItem) => i.task ? `t:${i.task.id}` : i.project ? `p:${i.project.id}` : `k:${i.kind}`
  let room = MAX_INFO_LINES
  let hidden = 0
  const sections: OrgMailSection[] = []
  const byProject = groupBy(items, (i) => i.project?.id ?? '')
  // « Autres » (aucun projet lisible) ferme toujours la liste.
  byProject.sort((a, b) => Number(!a[0].project) - Number(!b[0].project))
  for (const group of byProject) {
    const project = group[0].project
    const lines = groupBy(group, lineKey)
    const shown = lines.slice(0, Math.max(room, 0))
    room -= shown.length
    hidden += lines.length - shown.length
    if (shown.length === 0) continue
    sections.push({
      heading: project?.name ?? t.others,
      headingHref: project ? projectUrl(input.appUrl, project.id) : undefined,
      lines: shown.map((g) => infoLine(g, input)),
    })
  }
  if (hidden > 0 && sections.length > 0) {
    sections[sections.length - 1].lines.push({ title: t.more(hidden), href: `${input.appUrl}/entreprise` })
  }
  return sections
}

/** La phrase qui résume UNE chose, pour le sujet horaire. */
function headline(i: DigestItem, t: DigestTexts): string {
  if (i.needsValidation && i.task) return `${t.validationAsked(i.actorName)}${t.sep}${i.task.name}`
  if (i.kind === 'mention' && i.task) return `${t.mentioned(i.actorName)}${t.sep}${i.task.name}`
  const where = i.task && i.project ? ` (${i.project.name})` : ''
  if (i.kind === 'task_assigned' && i.task) return `${t.assigned(i.actorName, t.quote(i.task.name))}${where}`
  const object = i.task ?? i.project
  if (object) return `${eventLabel(i, t)}${t.sep}${object.name}${where}`
  return t.generic[i.kind] ?? t.generic._default
}

export function digestSubject(input: DigestInput): string {
  const { mode, orgName, items, locale } = input
  const t = TEXTS[locale]
  if (mode === 'daily') return oneLine(t.dailySubject(orgName, items.length, pluralForm(locale, items.length)), 160)
  const actions = groupBy(items.filter(isAction), (i) => `${i.needsValidation}:${i.task!.id}`)
  const main = actions.length > 1
    ? t.waitingSubject(actions.length, pluralForm(locale, actions.length))
    : headline(actions[0]?.[0] ?? [...items].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))[0], t)
  return oneLine(`${orgName}${t.sep}${main}`, 160)
}

export function composeDigest(input: DigestInput): OrgMail {
  const { orgName, items, locale, appUrl } = input
  const t = TEXTS[locale]
  const actions = items.filter(isAction)
  const info = items.filter((i) => !isAction(i))
  const blocks = []
  if (actions.length > 0) {
    blocks.push({ label: t.waiting, sections: [{ heading: '', lines: actionLines(actions, input) }] })
  }
  // Sans demande au-dessus, « Pour information » n'oppose rien : pas de bandeau.
  if (info.length > 0) blocks.push({ label: actions.length > 0 ? t.info : undefined, sections: infoSections(info, input) })
  const subject = digestSubject(input)
  return renderOrgMail({
    lang: locale,
    subject,
    eyebrow: 'Cosmo',
    title: orgName,
    blocks,
    cta: { label: t.seeAll, href: `${appUrl}/entreprise` },
    footer: [{ text: t.footer }],
  })
}
