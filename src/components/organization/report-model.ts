// ═══════════════════════════════════════════════════════════════════
// Modèle du PDF d'un rapport : les mêmes chiffres et les mêmes phrases que
// l'écran, déjà traduits.
// ═══════════════════════════════════════════════════════════════════

import {
  eventMinutes,
  toDayKey,
  type AggregatedReport,
  type PersonActivity,
  type ReportScope,
} from '@/modules/org-reports';
import type { Translator } from '@/i18n/useT';
import type { ReportKpi } from './ReportKpis';
import type { StuckRow } from './report-insights.text';
import type { ReportPdfModel } from './report-pdf';

export interface ReportModelInput {
  tr: Pick<Translator<'orgAdmin'>, 't' | 'tp' | 'locale'>;
  scope: ReportScope;
  scopeName: string;
  from: string;
  to: string;
  periodLabel: string;
  report: AggregatedReport;
  people: PersonActivity[];
  personName: (id: string | null, frozen: string | null) => string;
  fmtDay: (key: string, opts: Intl.DateTimeFormatOptions) => string;
  fmtTime: (iso: string) => string;
  fmtDuration: (minutes: number) => string;
  kpis: ReportKpi[];
  stuck: { rows: StuckRow[]; more: string | null } | null;
}

export const buildReportModel = ({
  tr, scope, scopeName, from, to, periodLabel, report, people, personName,
  fmtDay, fmtTime, fmtDuration, kpis, stuck,
}: ReportModelInput): ReportPdfModel => {
  const { t, tp, locale } = tr;
  const multiDay = from !== to;
  const progressDetail = (before: number | null, after: number, done: boolean, doneLabel: string) =>
    `${before !== null ? `${before} → ` : ''}${after} %${done ? ` · ${doneLabel}` : before !== null ? ` · ${t('reports.projectDelta', { count: after - before })}` : ''}`;
  return {
    fileName: `rapport-${scope.kind === 'org' ? 'entreprise' : scopeName.toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${from}_${to}.pdf`,
    title: t('reports.title'),
    scopeLabel: scopeName,
    periodLabel: periodLabel.charAt(0).toUpperCase() + periodLabel.slice(1),
    generatedLabel: t('reports.pdfGenerated', { date: new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(new Date()) }),
    pageLabel: (page, total) => t('reports.pdfPage', { page, total }),
    summaryTitle: '',
    summary: [],
    kpis: kpis.map((k) => ({
      label: k.label,
      value: String(k.value),
      trend: null,
      tone: null,
      series: [],
    })),
    stuck: stuck && stuck.rows.length > 0 ? {
      title: t('lot12Reports.stuckTitle'),
      note: '',
      warning: stuck.more,
      blocks: stuck.rows.map((r) => ({
        title: r.name,
        value: r.since,
        detail: [t(r.kind === 'blocked' ? 'lot12Reports.blockedOne' : 'lot12Reports.validationOne'), r.project].filter(Boolean).join(', '),
        items: [],
        more: null,
      })),
    } : undefined,
    projectsTitle: t('reports.projectsTitle'),
    projects: report.projects.map((p) => ({
      name: p.name, before: p.before, after: p.after, badge: null,
      detail: progressDetail(p.before, p.after, p.after >= 100, t('reports.projectDone')),
    })),
    krsTitle: t('reports.krsTitle'),
    krs: report.krs.map((k) => ({
      name: k.title, sub: k.okrTitle, before: k.before ?? k.after, after: k.after, badge: null,
      detail: progressDetail(k.before, k.after, k.completed, t('reports.krCompleted')),
    })),
    peopleTitle: t('reports.peopleTitle'),
    people: people.map((person) => ({
      name: personName(person.userId, person.userName),
      meta: `${tp('reports.groupCount', person.tasks.length)} · ${tp('reports.eventCount', person.events.length)}`,
      tasksTitle: t('reports.colTasks'),
      eventsTitle: t('reports.colEvents'),
      noTasks: t('reports.noPersonTasks'),
      noEvents: t('reports.noPersonEvents'),
      tasks: person.tasks.map((task) => ({
        text: task.name,
        when: multiDay ? fmtDay(toDayKey(new Date(task.at)), { day: 'numeric', month: 'short' }) : '',
      })),
      events: person.events.map((e) => ({
        text: `${e.title} · ${fmtDuration(eventMinutes(e))}`,
        when: `${multiDay ? `${fmtDay(toDayKey(new Date(e.start)), { weekday: 'short', day: 'numeric' })} ` : ''}${fmtTime(e.start)}`,
      })),
    })),
    teamsTitle: '',
    teams: [],
    footer: t('reports.footer'),
  };
};
