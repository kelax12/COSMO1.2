// ═══════════════════════════════════════════════════════════════════
// Gabarit commun des e-mails d'activité de l'entreprise (résumé, lundi,
// rapport programmé). Module PUR : exécuté par vitest.
// ═══════════════════════════════════════════════════════════════════
//
// Une seule description produit le texte brut ET le HTML : les deux ne
// divergent pas. HTML en tableaux et styles en ligne (Gmail, Outlook).
//
// 🔴 Toute valeur passe par `escapeHtml` (un nom de tâche est écrit par
// n'importe quel membre). Un lien n'est émis que s'il est `https://`.

import { escapeHtml } from './billing-mail-layout.ts'

export interface OrgMailLine {
  title: string
  href?: string
  /** Seconde ligne, plus discrète. */
  detail?: string
  /** Mot d'état à droite (« En danger »), jamais porté par la seule couleur. */
  status?: { label: string; tone: 'bad' | 'warn' | 'good' }
  action?: { label: string; href: string }
}

export interface OrgMailSection {
  heading: string
  headingHref?: string
  lines: OrgMailLine[]
}

/** Bandeau qui ouvre une famille de sections (« Attend votre réponse »). */
export interface OrgMailBlock {
  label?: string
  sections: OrgMailSection[]
}

export interface OrgMailContent {
  lang: string
  subject: string
  eyebrow: string
  title: string
  blocks: OrgMailBlock[]
  cta?: { label: string; href: string }
  footer: { text: string; href?: string }[]
}

export interface OrgMail {
  subject: string
  text: string
  html: string
}

/** Un sujet tient sur une ligne et reste lisible. */
export function oneLine(s: string, max = 120): string {
  const flat = s.replace(/\s+/g, ' ').trim()
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat
}

const safe = (href: string | undefined): string | undefined => (href?.startsWith('https://') ? href : undefined)

const FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const INK = '#0f172a'
const MUTED = '#475569'
const LINE = '#e2e8f0'
const PANEL = '#f1f5f9'
const LINK = '#1d4ed8'
const BRAND = '#2563eb'
const TONE = { bad: '#b91c1c', warn: '#92400e', good: '#166534' }

function renderText(c: OrgMailContent): string {
  const out: string[] = [c.title, '']
  for (const b of c.blocks) {
    if (b.label) out.push(b.label.toUpperCase(), '')
    for (const s of b.sections) {
      const url = safe(s.headingHref)
      if (s.heading) out.push(url ? `${s.heading} : ${url}` : s.heading)
      for (const l of s.lines) {
        const parts = [l.title, l.status?.label, l.detail].filter(Boolean).join(' · ')
        const link = safe(l.action?.href) ?? safe(l.href)
        out.push(`- ${parts}`)
        if (link) out.push(`  ${l.action ? `${l.action.label} : ` : ''}${link}`)
      }
      out.push('')
    }
  }
  if (c.cta && safe(c.cta.href)) out.push(`${c.cta.label} : ${c.cta.href}`, '')
  for (const f of c.footer) out.push(safe(f.href) ? `${f.text} : ${f.href}` : f.text)
  return out.join('\n')
}

function anchor(href: string | undefined, label: string, style: string): string {
  const url = safe(href)
  return url
    ? `<a href="${escapeHtml(url)}" style="${style}">${escapeHtml(label)}</a>`
    : `<span style="${style.replace(LINK, INK)};text-decoration:none">${escapeHtml(label)}</span>`
}

function renderLine(l: OrgMailLine): string {
  const e = escapeHtml
  const status = l.status
    ? `<td align="right" valign="top" style="padding:8px 0 0 12px;font-size:13px;font-weight:600;white-space:nowrap;color:${TONE[l.status.tone]}">${e(l.status.label)}</td>`
    : ''
  const action = l.action && safe(l.action.href)
    ? `<div style="padding-top:6px"><a href="${e(l.action.href)}" style="display:inline-block;border:1px solid ${LINE};border-radius:8px;padding:5px 12px;font-size:13px;color:${LINK};text-decoration:none">${e(l.action.label)}</a></div>`
    : ''
  return `<tr><td style="padding:8px 0 0;font-size:14px;line-height:1.45;word-break:break-word">`
    + anchor(l.href, l.title, `color:${LINK};text-decoration:underline`)
    + (l.detail ? `<div style="font-size:12px;color:${MUTED}">${e(l.detail)}</div>` : '')
    + action
    + `</td>${status || '<td></td>'}</tr>`
}

export function renderOrgMail(c: OrgMailContent): OrgMail {
  const e = escapeHtml
  const blocks = c.blocks.map((b) => {
    const label = b.label
      ? `<tr><td style="padding:22px 24px 0"><h2 style="margin:0;font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${MUTED}">${e(b.label)}</h2></td></tr>`
      : ''
    const sections = b.sections.map((s) =>
      `<tr><td style="padding:14px 24px 0"><div style="border-top:1px solid ${LINE};padding-top:12px">`
      + (s.heading ? `<h3 style="margin:0;font-size:14px;font-weight:600">${anchor(s.headingHref, s.heading, `color:${s.headingHref ? LINK : INK};text-decoration:none`)}</h3>` : '')
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${s.lines.map(renderLine).join('')}</table>`
      + `</div></td></tr>`,
    ).join('')
    return label + sections
  }).join('')

  const cta = c.cta && safe(c.cta.href)
    ? `<tr><td style="padding:22px 24px 0"><a href="${e(c.cta.href)}" style="display:inline-block;background:${BRAND};color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:8px">${e(c.cta.label)}</a></td></tr>`
    : ''
  const footer = c.footer
    .map((f) => (safe(f.href) ? `<a href="${e(f.href as string)}" style="color:${MUTED};text-decoration:underline">${e(f.text)}</a>` : e(f.text)))
    .join('<br>')

  const html = `<!doctype html><html lang="${e(c.lang)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(c.subject)}</title></head>`
    + `<body style="margin:0;padding:0;background:${PANEL}">`
    + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PANEL}"><tr><td align="center" style="padding:24px 12px">`
    + `<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;background:#ffffff;border:1px solid ${LINE};border-radius:14px;${FONT};color:${INK}">`
    + `<tr><td style="padding:22px 24px 0"><div style="font-size:12px;color:${MUTED}">${e(c.eyebrow)}</div>`
    + `<h1 style="margin:4px 0 0;font-size:19px;line-height:1.35;font-weight:600;word-break:break-word">${e(c.title)}</h1></td></tr>`
    + blocks
    + cta
    + `<tr><td style="padding:22px 24px;font-size:12px;line-height:1.7;color:${MUTED}">${footer}</td></tr>`
    + `</table></td></tr></table></body></html>`

  return { subject: oneLine(c.subject, 160), text: renderText(c), html }
}
