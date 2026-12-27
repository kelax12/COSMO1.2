import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Bar, BarChart, XAxis, YAxis, CartesianGrid, Line, LineChart } from 'recharts';
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart';
import WorkSummaryCard, { ProgressRing } from './WorkSummaryCard';
import { startOfWeek } from 'date-fns';
import { useOkrFigures } from './use-okr-figures';
import { useTeamTaskWorkingSet, useTeamProjects, TEAM_TASKS_READ_LIMIT, type TeamProject, type TeamTask } from '@/modules/team-projects';
import { useTeamOKRs, type TeamOKR } from '@/modules/team-okrs';
import type { OrgMember } from '@/modules/organizations';
import { useOrgTeams, useOrgTeamMembers } from '@/modules/org-teams';
import { projectColor } from './team-projects.helpers';
import { Download, ClipboardCheck } from 'lucide-react';
import {
  STATS_PERIODS, type StatsPeriod, periodStart, filterByActivity, scopeOkrs,
  summarize, memberLoad, overdueByMember,
  projectBreakdown, velocityByWeek, comparedWindows, periodFlow, completionTrend, isOverdue,
  memberWorkload,
} from './team-stats.helpers';
import TeamWorkloadCard from './TeamWorkloadCard';
import PeriodCompareCard from './PeriodCompareCard';
import TruncatedDataNotice from './TruncatedDataNotice';
import { offersWeeklyReview, reviewPath } from './weekly-review.links';
import { buildOrgLink } from './deep-link.helpers';
import { LoadFailed } from './OrgPagePrimitives';
import { TeamOverviewSkeleton } from './OrgLoadingSkeletons';
import StatsScopeSelect from './StatsScopeSelect';
import { defaultScope, scopeMembers, scopeTasks, type StatsScope } from './stats-scope.helpers';
import { useT } from '@/i18n/useT';
import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';

interface TeamOverviewTabProps {
  orgId: string;
  members: OrgMember[];
  /** Admin : stats de toute l'entreprise ; manager : son sous-arbre (#13). */
  isAdmin: boolean;
  currentUserId?: string;
}

const firstName = (name: string) => name.split(' ')[0];

// Les libellés viennent du catalogue au RENDU : une constante de module serait
// figée au premier import (cf. src/i18n/catalog.ts).
const velocityColor = '#10b981';
const trendColor = '#6366f1';


const SectionCard = ({ title, children, aside }: {
  title: string; children: React.ReactNode; aside?: React.ReactNode;
}) => (
  <div className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4 sm:p-5">
    <div className="flex items-center justify-between gap-2 mb-4">
      <h3 className="text-sm max-md:text-title max-md:tracking-[-0.025em] font-bold text-[rgb(var(--color-text-primary))]">{title}</h3>
      {aside}
    </div>
    {children}
  </div>
);

const EmptyRow = ({ children }: { children: React.ReactNode }) => (
  <p className="text-xs text-[rgb(var(--color-text-muted))] py-6 text-center">{children}</p>
);

/** Barre horizontale (div) : ratio 0..1 → largeur, couleur Tailwind. */
const MiniBar = ({ ratio, colorClass }: { ratio: number; colorClass: string }) => (
  <span className="flex-1 h-1.5 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden min-w-[40px]">
    <span className={`block h-full rounded-full ${colorClass}`} style={{ width: `${Math.max(0, Math.min(1, ratio)) * 100}%` }} />
  </span>
);

const NO_TASKS: TeamTask[] = [];
const NO_PROJECTS: TeamProject[] = [];
const NO_OKRS: TeamOKR[] = [];

const useOverviewData = (orgId: string, since: string | null) => {
  const tasks = useTeamTaskWorkingSet(orgId, since);
  const projects = useTeamProjects(orgId);
  const okrs = useTeamOKRs(orgId);
  const reads = [tasks, projects, okrs];
  return {
    allTasks: tasks.data ?? NO_TASKS,
    projects: projects.data ?? NO_PROJECTS,
    allOkrs: okrs.data ?? NO_OKRS,
    isLoading: reads.some((r) => r.isLoading),
    // Une lecture en échec ne se chiffre pas : des zéros passeraient pour un état réel.
    failed: reads.some((r) => r.isLoadingError),
    retry: () => reads.forEach((r) => void r.refetch()),
  };
};

/**
 * Onglet Statistiques (#13, point 5) — dérivé côté client des tâches et OKR :
 * sélecteur de période, cartes de synthèse, charge & complétion par membre,
 * répartition par projet, vélocité hebdo, tendance du taux de complétion,
 * avancement OKR détaillé, retards par membre.
 *
 * Périmètre : admin → toute l'entreprise ; manager → soi + son sous-arbre.
 * La période filtre les tâches par date de création ; les OKR restent « en
 * direct » (jauge de l'état courant, pas une activité datée).
 */
const TeamOverviewTab = ({ orgId, members, isAdmin, currentUserId }: TeamOverviewTabProps) => {
  const { t: ta, tp: tpOrgAdmin } = useT('orgAdmin');
  // Configs de graphique construites au RENDU : elles portent des libellés
  // traduits, une constante de module les figerait au premier import.
  const velocityConfig = { completed: { label: ta('overview.completed'), color: velocityColor } } satisfies ChartConfig;
  const trendConfig = { rate: { label: ta('overview.completionRate'), color: trendColor } } satisfies ChartConfig;
  const [period, setPeriod] = useState<StatsPeriod>('30');
  const start = useMemo(() => periodStart(period), [period]);
  // Lecture ciblée sur la période (audit) : les tâches OUVERTES,
  // plus celles terminées depuis le lundi de la semaine où commence la
  // fenêtre (premier seau de `weekBuckets`, et la semaine précédente que lit
  // la revue hebdomadaire). Avant, l'onglet lisait les 1 000 dernières tâches
  // CRÉÉES de l'organisation et calculait tout sur cet extrait.
  // Sur 7, 30 et 90 jours, cartes, charge, répartitions, retards et vélocité
  // sont exacts. La tendance se calcule sur la même population que les
  // cartes (les tâches actives dans la fenêtre) : une tâche close avant la
  // fenêtre n'y figure plus. « Tout » reste une lecture complète, plafonnée,
  // et le dit par un bandeau.
  // Comparaison de période (reco UI n° 38) : la lecture remonte à la fenêtre
  // PRÉCÉDENTE, sinon ses complétions manqueraient et la variation serait
  // fausse. Tout le reste filtre déjà sur `start`.
  const windows = useMemo(() => comparedWindows(period), [period]);
  const since = useMemo(
    () => (windows ? startOfWeek(windows.previous[0], { weekStartsOn: 1 }).toISOString() : null),
    [windows],
  );
  const { allTasks, projects, allOkrs, isLoading, failed, retry } = useOverviewData(orgId, since);
  const truncated = allTasks.length >= TEAM_TASKS_READ_LIMIT;
  const navigate = useNavigate();
  const { data: teams = [] } = useOrgTeams(orgId);
  const { data: teamMembers = [] } = useOrgTeamMembers(orgId);
  const scopeCtx = useMemo(
    () => ({ members, teamMembers, currentUserId, isAdmin }),
    [members, teamMembers, currentUserId, isAdmin],
  );
  // Périmètre (M3) : hiérarchie, équipe ou projet. `null` = pas encore choisi,
  // on suit le défaut (qui dépend des équipes, chargées après le premier rendu).
  const [chosenScope, setChosenScope] = useState<StatsScope | null>(null);
  const scope = chosenScope ?? defaultScope(teams, scopeCtx);

  // Revue de la semaine : elle sert à arbitrer la charge d'AUTRES
  // personnes. Réservée à l'admin depuis que la hiérarchie n'ouvre plus rien
  // (mig. 229).
  const canReview = offersWeeklyReview(isAdmin);

  // Membres et tâches du périmètre choisi (règles : stats-scope.helpers.ts).
  const scopedMembers = useMemo(() => scopeMembers(scope, scopeCtx, allTasks), [scope, scopeCtx, allTasks]);
  const scopedTasks = useMemo(
    () => scopeTasks(scope, scopeCtx, allTasks, scopedMembers),
    [scope, scopeCtx, allTasks, scopedMembers],
  );

  // OKR du périmètre : admin → tout ; manager → KR assignés à son sous-arbre
  // + objectifs collectifs (reco #15, cohérence avec tâches/membres).
  const okrs = useMemo(() => {
    const memberIds = new Set(scopedMembers.map((m) => m.userId));
    return scopeOkrs(allOkrs, memberIds, isAdmin && chosenScope?.kind !== 'team' && chosenScope?.kind !== 'project');
  }, [allOkrs, scopedMembers, isAdmin, chosenScope]);

  // Tâches « actives » dans la fenêtre (ouvertes, créées ou terminées dedans) —
  // base des cartes et répartitions (reco #13 : plus de biais createdAt).
  const periodTasks = useMemo(() => filterByActivity(scopedTasks, start), [scopedTasks, start]);

  const summary = useMemo(() => summarize(periodTasks), [periodTasks]);
  const { okrProgress, okrStats } = useOkrFigures(orgId, okrs);
  const load = useMemo(() => memberLoad(periodTasks, scopedMembers), [periodTasks, scopedMembers]);
  // Charge : calculée sur les tâches du périmètre SANS filtre de période — une
  // tâche ouverte pèse sur l'équipe qu'elle ait été créée hier ou il y a six
  // mois. La borner à la fenêtre affichée sous-estimerait la charge réelle.
  const workload = useMemo(() => memberWorkload(scopedTasks, scopedMembers), [scopedTasks, scopedMembers]);
  const overdueMembers = useMemo(() => overdueByMember(periodTasks, scopedMembers), [periodTasks, scopedMembers]);
  const byProject = useMemo(() => projectBreakdown(periodTasks, projects), [periodTasks, projects]);
  const velocity = useMemo(() => velocityByWeek(scopedTasks, start), [scopedTasks, start]);
  const trend = useMemo(() => completionTrend(scopedTasks, start), [scopedTasks, start]);

  // ⚠️ Ne PAS écrire `.filter(isOverdue)` : `Array.filter` passe (item, index,
  // array), donc l'index atterrirait dans le paramètre `now` de `isOverdue`.
  // TypeScript l'attrape (types incompatibles), mais l'intention mérite d'être
  // écrite : la lambda est obligatoire.
  const overdueTasks = useMemo(() => periodTasks.filter((t) => isOverdue(t)), [periodTasks]);
  const maxOpen = Math.max(1, ...load.map((m) => m.open));
  const maxProjectOpen = Math.max(1, ...byProject.map((p) => p.open));
  const maxOverdue = Math.max(1, ...overdueMembers.map((m) => m.count));
  const hasVelocity = velocity.some((v) => v.completed > 0);
  const hasTrend = trend.some((t) => t.rate > 0);

  const periodDays = STATS_PERIODS.find((p) => p.id === period)?.days ?? null;
  const periodLabel = periodDays === null
    ? ta('overview.periodAll')
    : ta('overview.periodDays', { count: periodDays });
  const periodHint = period === 'all' ? ta('overview.sinceStart') : ta('overview.activeOver', { period: periodLabel });

  const flows = useMemo(() => {
    if (!windows) return null;
    return {
      current: periodFlow(scopedTasks, windows.current[0], windows.current[1]),
      previous: periodFlow(scopedTasks, windows.previous[0], windows.previous[1]),
    };
  }, [scopedTasks, windows]);

  // Rapport en un clic (reco UI n° 40) : UN fichier, format « long »
  // (section, élément, mesure, valeur), qui s'ouvre tel quel dans un tableur.
  // Trois fichiers successifs étaient bloqués par Safari au-delà du premier.
  // `csv-export` chargé AU CLIC : importé en dur, il devenait un lot partagé
  // de plus dans les préchargements de `OrganizationPage` (à son plafond).
  const handleExport = async () => {
    const { downloadCSV } = await import('@/lib/csv-export');
    const S = { summary: ta('ui.report.summary'), member: ta('ui.report.members'), project: ta('ui.report.projects'), okr: ta('ui.report.okr') };
    const rows: (string | number)[][] = [
      [S.summary, periodLabel, ta('overview.csvTotal'), summary.total],
      [S.summary, periodLabel, ta('overview.csvDone'), summary.completed],
      [S.summary, periodLabel, ta('overview.csvOverdue'), summary.overdueCount],
      [S.summary, periodLabel, ta('overview.csvRate'), summary.completionRate],
      [S.summary, periodLabel, ta('overview.okrProgressLabel'), okrProgress],
    ];
    if (flows) {
      rows.push(
        [S.summary, ta('ui.compare.previous'), ta('ui.compare.created'), flows.previous.created],
        [S.summary, ta('ui.compare.previous'), ta('ui.compare.completed'), flows.previous.completed],
        [S.summary, periodLabel, ta('ui.compare.created'), flows.current.created],
        [S.summary, periodLabel, ta('ui.compare.completed'), flows.current.completed],
      );
    }
    for (const m of load) {
      const overdue = overdueMembers.find((o) => o.userId === m.userId)?.count ?? 0;
      rows.push(
        [S.member, m.name, ta('overview.csvOpen'), m.open],
        [S.member, m.name, ta('overview.csvDone'), m.done],
        [S.member, m.name, ta('overview.csvRate'), m.completionRate],
        [S.member, m.name, ta('overview.csvOverdue'), overdue],
      );
    }
    for (const p of byProject) {
      rows.push([S.project, p.name, ta('overview.openShort'), p.open], [S.project, p.name, ta('overview.overdueShort'), p.overdue]);
    }
    for (const o of okrStats) rows.push([S.okr, o.title, ta('overview.csvProgress'), o.progress]);
    downloadCSV(
      'cosmo-rapport-entreprise',
      [ta('ui.report.colSection'), ta('ui.report.colItem'), ta('ui.report.colMeasure'), ta('ui.report.colValue')],
      rows,
    );
  };

  return (
    <div className="space-y-5">
      {/* En-tête : sélecteur de période */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <StatsScopeSelect
          orgId={orgId}
          scope={scope}
          onScope={setChosenScope}
          teams={teams}
          ctx={scopeCtx}
        />
        <div className="flex items-center gap-2 flex-wrap max-md:w-full">
          <div className="inline-flex items-center rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-0.5 max-md:flex-1 max-md:rounded-[12px] max-md:border-0 max-md:bg-[rgb(var(--color-chip-page))] max-md:p-[3px]" role="tablist" aria-label={ta('overview.period')}>
            {STATS_PERIODS.map((p) => (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={period === p.id}
                onClick={() => setPeriod(p.id)}
                className={`${TAP_AREA_44_Y} px-3 max-md:px-2.5 py-1.5 text-xs font-semibold rounded-lg max-md:h-[38px] max-md:flex-1 max-md:rounded-[9px] max-md:text-label max-md:font-medium whitespace-nowrap transition-colors ${
                  period === p.id
                    ? 'bg-[rgb(var(--color-accent))] text-[rgb(var(--color-background))] max-md:bg-[rgb(var(--color-text-primary))]'
                    : 'text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]'
                }`}
              >
                {p.days === null ? ta('overview.periodAll') : ta('overview.periodDays', { count: p.days })}
              </button>
            ))}
          </div>
          {canReview && (
            <button
              type="button"
              onClick={() => navigate(reviewPath(
                scope.kind === 'team' ? `team:${scope.teamId}` : scope.kind === 'project' ? `project:${scope.projectId}` : 'base',
              ))}
              // Maquette 277 : sur mobile, un lien, plus un bloc violet sur trois lignes.
              className="max-md:order-last max-md:basis-full max-md:justify-start max-md:px-0 max-md:text-[rgb(var(--color-accent))] max-md:bg-transparent inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl text-white bg-indigo-600 hover:bg-indigo-700 transition-colors whitespace-nowrap"
            >
              <ClipboardCheck size={13} aria-hidden="true" className="max-md:hidden" /> {ta('weeklyReview.open')}
            </button>
          )}
          <button
            type="button"
            onClick={handleExport}
            disabled={isLoading || failed}
            // Maquette 278 : sur mobile, l'icône seule.
            aria-label={ta('ui.report.export')}
            className="max-md:border-0 max-md:px-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] transition-colors disabled:opacity-50"
          >
            <Download size={13} aria-hidden="true" className="max-md:w-[18px] max-md:h-[18px]" /> <span className="max-md:hidden">{ta('ui.report.export')}</span>
          </button>
        </div>
      </div>

      {/* Le sélecteur de période reste utilisable pendant le chargement ; tout
          ce qui porte un CHIFFRE attend. C'est l'onglet où le zéro faux coûte
          le plus cher : un manager y voyait son équipe à 0 tâche / 0 % avant de
          la voir à ses vrais chiffres. */}
      {isLoading ? (
        <TeamOverviewSkeleton label={ta('overview.loading')} />
      ) : failed ? (
        <LoadFailed when message={ta('loadErrors.stats')} onRetry={retry} className="py-10 text-center" />
      ) : (
      <>
      {truncated && <TruncatedDataNotice limit={TEAM_TASKS_READ_LIMIT} />}
      {/* Carte de synthèse « progress-first » */}
      <WorkSummaryCard
        title={tpOrgAdmin('summary.taskTotal', summary.total, { period: periodHint })}
        completed={summary.completed}
        inProgress={Math.max(0, summary.total - summary.completed - summary.overdueCount)}
        overdue={summary.overdueCount}
        emptyLabel={ta('overview.emptyPeriod')}
        aside={<ProgressRing value={okrProgress} label={ta('overview.okrProgressLabel')} />}
      />

      {/* Maquette 281 : sur mobile, la progression OKR en chiffre, plus un anneau. */}
      <div className="md:hidden flex items-center justify-between px-1 text-sm">
        <span className="text-[rgb(var(--color-text-secondary))]">{ta('overview.okrProgressLabel')}</span>
        <span className="font-semibold tabular-nums text-[rgb(var(--color-text-primary))]">{okrProgress} %</span>
      </div>

      {flows && (
        <PeriodCompareCard
          periodLabel={periodLabel}
          current={flows.current}
          previous={flows.previous}
        />
      )}

      {/* Charge de l'équipe — placée juste sous la synthèse : c'est la question
          la plus opérationnelle de l'onglet, elle ne doit pas se mériter. */}
      <TeamWorkloadCard rows={workload} members={scopedMembers} />

      {/* Par membre + Par projet */}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <SectionCard title={ta('overview.byMember')}>
          {load.every((m) => m.total === 0) ? (
            <EmptyRow>{ta('overview.emptyAssigned')}</EmptyRow>
          ) : (
            <ul className="space-y-2.5">
              {load.filter((m) => m.total > 0).map((m) => (
                <li key={m.userId} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-xs font-semibold text-[rgb(var(--color-text-primary))] truncate">{m.name}</span>
                  <MiniBar ratio={m.open / maxOpen} colorClass="bg-[rgb(var(--color-accent-solid))]" />
                  <span className="w-9 shrink-0 text-right text-xs tabular-nums text-[rgb(var(--color-text-muted))]" title={ta('overview.openTasks')}>
                    {m.open}
                  </span>
                  <span
                    className={`w-11 shrink-0 text-right text-xs font-semibold tabular-nums ${
                      m.completionRate >= 66 ? 'md:text-emerald-500 text-[rgb(var(--color-text-muted))]' : m.completionRate >= 33 ? 'md:text-amber-500 text-[rgb(var(--color-text-muted))]' : 'text-[rgb(var(--color-text-muted))]'
                    }`}
                    title={ta('overview.doneRatio', { done: m.done, total: m.total })}
                  >
                    {m.completionRate}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title={ta('overview.byProject')}>
          {byProject.length === 0 ? (
            <EmptyRow>{ta('overview.emptyByProject')}</EmptyRow>
          ) : (
            <ul className="space-y-2.5">
              {byProject.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${projectColor(p.color).dot}`} aria-hidden="true" />
                  <span className="w-24 shrink-0 text-xs font-semibold text-[rgb(var(--color-text-primary))] truncate">{p.name}</span>
                  <MiniBar ratio={p.open / maxProjectOpen} colorClass={projectColor(p.color).dot} />
                  <span className="w-8 shrink-0 text-right text-xs tabular-nums text-[rgb(var(--color-text-muted))]" title={ta('overview.openShort')}>{p.open}</span>
                  {p.overdue > 0 ? (
                    <span className="w-14 shrink-0 text-right text-[10px] font-semibold text-red-500" title={ta('overview.overdueShort')}>{ta('overview.workloadOverdue', { count: p.overdue })}</span>
                  ) : (
                    <span className="w-14 shrink-0" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {/* Vélocité + Tendance */}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <SectionCard title={ta('overview.velocity')}>
          {!hasVelocity ? (
            <EmptyRow>{ta('overview.emptyVelocity')}</EmptyRow>
          ) : (
            <ChartContainer config={velocityConfig} className="h-[200px] w-full">
              <BarChart data={velocity} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.4} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fontSize: 11 }} width={28} />
                <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                <Bar dataKey="completed" fill="var(--color-completed)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ChartContainer>
          )}
        </SectionCard>

        <SectionCard title={ta('overview.trend')}>
          {!hasTrend ? (
            <EmptyRow>{ta('overview.emptyTrend')}</EmptyRow>
          ) : (
            <ChartContainer config={trendConfig} className="h-[200px] w-full">
              <LineChart data={trend} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} strokeOpacity={0.4} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 10 }} interval="preserveStartEnd" />
                <YAxis tickLine={false} axisLine={false} domain={[0, 100]} tick={{ fontSize: 11 }} width={28} unit="%" />
                <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
                <Line dataKey="rate" type="monotone" stroke="var(--color-rate)" strokeWidth={2} dot={false} />
              </LineChart>
            </ChartContainer>
          )}
        </SectionCard>
      </div>

      {/* Avancement OKR détaillé */}
      <SectionCard title={ta('overview.okrProgressTitle')}>
        {okrStats.length === 0 ? (
          <EmptyRow>{ta('overview.emptyOkr')}</EmptyRow>
        ) : (
          <ul className="space-y-3">
            {okrStats.map((o) => (
              <li key={o.id}>
                <div className="flex items-center justify-between gap-3 mb-1">
                  <span className="text-xs font-semibold text-[rgb(var(--color-text-primary))] truncate">{o.title}</span>
                  <span className={`text-xs font-bold tabular-nums shrink-0 ${
                    o.progress >= 66 ? 'text-emerald-500' : o.progress >= 33 ? 'text-amber-500' : 'text-red-500'
                  }`}>
                    {o.progress}%
                  </span>
                </div>
                <MiniBar
                  ratio={o.progress / 100}
                  colorClass={o.progress >= 66 ? 'bg-emerald-500' : o.progress >= 33 ? 'bg-amber-500' : 'bg-red-500'}
                />
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      {/* Retards par membre + liste des tâches en retard */}
      {summary.overdueCount > 0 && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          <SectionCard title={ta('overview.overdueByMember')}>
            <ul className="space-y-2.5">
              {overdueMembers.map((m) => (
                <li key={m.userId} className="flex items-center gap-3">
                  <span className="w-20 shrink-0 text-xs font-semibold text-[rgb(var(--color-text-primary))] truncate">{m.name}</span>
                  <MiniBar ratio={m.count / maxOverdue} colorClass="bg-red-500" />
                  <span className="w-6 shrink-0 text-right text-xs font-semibold tabular-nums text-red-500">{m.count}</span>
                </li>
              ))}
            </ul>
          </SectionCard>

          <div className="rounded-2xl border border-red-300/60 dark:border-red-700/40 bg-red-50/50 dark:bg-red-900/10 p-4 sm:p-5">
            <h3 className="text-sm font-bold text-red-600 dark:text-red-400 mb-3">
              {ta('summary.overdueTasks', { count: overdueTasks.length })}
            </h3>
            <ul className="space-y-1.5">
              {overdueTasks.slice(0, 6).map((t) => {
                const names = t.assigneeIds
                  .map((id) => scopedMembers.find((m) => m.userId === id))
                  .filter((m): m is OrgMember => !!m)
                  .map((m) => firstName(m.displayName));
                return (
                  <li key={t.id}>
                    {/* Cliquable — ouvre la tâche pour la modifier (même
                        deep-link `?task=` que la revue hebdomadaire). */}
                    <button
                      type="button"
                      onClick={() => navigate(buildOrgLink('projects', { task: t.id }))}
                      className="w-full flex items-center justify-between text-sm gap-3 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-[rgb(var(--color-hover))] transition-colors text-left"
                      aria-label={t.name}
                    >
                      <span className="text-[rgb(var(--color-text-primary))] truncate">{t.name}</span>
                      {names.length > 0 && (
                        <span className="text-xs text-[rgb(var(--color-text-muted))] shrink-0">
                          {names.slice(0, 2).join(', ')}{names.length > 2 ? ` +${names.length - 2}` : ''}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      )}

      </>
      )}
    </div>
  );
};

export default TeamOverviewTab;
