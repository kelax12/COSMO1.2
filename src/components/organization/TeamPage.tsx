import { Suspense, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router';
import { CalendarPlus, Pencil, Trash2, ChevronRight, ChevronDown, ChevronUp, MoreHorizontal } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { startOfDay, subDays } from 'date-fns';
import { useOrgTeams, useOrgTeamMembers } from '@/modules/org-teams';
import type { OrgMember } from '@/modules/organizations';
import { useTeamProjects, useTeamTaskWorkingSet, useTeamProjectTaskStats } from '@/modules/team-projects';
import { LoadFailed, OrgBreadcrumb } from './OrgPagePrimitives';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import TeamMembersPanel from './TeamMembersPanel';
import { EditTeamModal } from './CreateTeamModal';
import TeamAvatars from './TeamAvatars';
import TeamPageBlock from './TeamPageBlock';
import TeamTasksSection from './TeamTasksSection';
import TeamWorkloadSection from './TeamWorkloadSection';
import DeleteTeamDialog from './DeleteTeamDialog';
import { OrgTabSkeleton } from './OrgLoadingSkeletons';
import { buildOrgLink, orgSectionPath } from './deep-link.helpers';
import { effectiveKrRatio, okrRatioPercent } from './okr-execution.helpers';
import { useOkrsWithExecution } from './use-okr-execution';
import { projectColorHex } from './team-projects.helpers';
import {
  TEAM_STATS_WINDOW_DAYS,
  canManageTeam,
  computeTeamStats,
  sortTeamMembers,
  teamOkrsOf,
  teamOverdueCount,
  teamProjectsOf,
  canReadTeamFigures,
} from './team-page.helpers';
import { useT } from '@/i18n/useT';

interface TeamPageProps {
  orgId: string;
  teamId: string;
  members: OrgMember[];
  currentUserId?: string;
  isAdmin: boolean;
}

// Chargée à l'ouverture : la page d'équipe n'en paie rien tant qu'on ne planifie pas.
const TeamEventDialog = lazyWithRetry(() => import('./TeamEventDialog'));

const cardClass = 'rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))]';
const headingClass = 'text-base font-bold text-[rgb(var(--color-text-primary))]';
const rowClass = 'flex items-center gap-3 px-5 py-3 min-h-12 hover:bg-[rgb(var(--color-hover))]';
/** Un trait entre deux projets, deux OKR. */
const listClass = 'divide-y divide-[rgb(var(--color-border-muted))] pb-2';

/** Chiffre en ligne : valeur puis libellé. */
const StatInline = ({ label, value, tone, to }: { label: string; value: string; tone?: 'danger'; to: string }) => (
  <div className="flex items-baseline gap-2">
    <dt className="order-2 text-sm text-[rgb(var(--color-text-muted))]">{label}</dt>
    <dd className={`order-1 text-2xl font-bold tabular-nums ${tone === 'danger' ? 'text-red-500' : 'text-[rgb(var(--color-text-primary))]'}`}>
      <Link to={to} aria-label={`${value} ${label}`} className="hover:underline">{value}</Link>
    </dd>
  </div>
);

interface TeamHeaderStatsProps {
  teamId: string;
  visible: boolean;
  hasProjects: boolean;
  open: number;
  overdue: number;
}

/** Tâches ouvertes et en retard des projets actifs, chacune vers sa liste. */
const TeamHeaderStats = ({ teamId, visible, hasProjects, open, overdue }: TeamHeaderStatsProps) => {
  const { t } = useT('org');
  const note = !visible ? t('lot6Teams.restricted') : hasProjects ? null : t('teamPage.statsEmpty');
  return (
    <section className="mt-5 max-md:hidden" aria-labelledby="team-stats-title">
      <h3 id="team-stats-title" className="sr-only">{t('teamPage.statsTitle', { days: TEAM_STATS_WINDOW_DAYS })}</h3>
      {note ? (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{note}</p>
      ) : (
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <StatInline label={t('teamPage.statOpen')} value={String(open)} to={buildOrgLink('tasks', undefined, { fTeam: teamId, fStatus: 'open' })} />
          <StatInline label={t('teamPage.statOverdue')} value={String(overdue)} tone={overdue > 0 ? 'danger' : undefined} to={buildOrgLink('tasks', undefined, { fTeam: teamId, fStatus: 'overdue' })} />
        </dl>
      )}
    </section>
  );
};

/**
 * Id inconnu, équipe supprimée, ou lien venu d'une autre organisation : la RLS
 * rend la même absence dans les trois cas, l'écran aussi. Une lecture en échec
 * n'en est pas une.
 */
const MissingTeam = ({ failed, onRetry }: { failed: boolean; onRetry: () => void }) => {
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  if (failed) return <LoadFailed when message={ta('loadErrors.teams')} onRetry={onRetry} />;
  return <p className="text-sm text-[rgb(var(--color-text-muted))] py-8 text-center">{t('teamPage.notFound')}</p>;
};

/**
 * Page d'une équipe, `/entreprise/teams/:id` (audit Membres :
 * « l'équipe n'est qu'une étiquette »). Description, responsables, membres,
 * projets, OKR, statistiques et charge par membre, lus sous la RLS de
 * l'appelant : il ne voit que les projets et OKR auxquels il a déjà accès.
 *
 * Mise en page : contenu en liste dense à gauche, l'équipe
 * dans un panneau latéral, la charge de travail en pleine largeur dessous.
 */
const TeamPage = ({ orgId, teamId, members, currentUserId, isAdmin }: TeamPageProps) => {
  const { t, tp } = useT('org');
  const { data: teams = [], isLoading: loadingTeams, isLoadingError: teamsFailed, refetch: retryTeams } = useOrgTeams(orgId);
  const { data: memberships = [] } = useOrgTeamMembers(orgId);
  const { data: projects = [] } = useTeamProjects(orgId);
  const { okrs, okrExec } = useOkrsWithExecution(orgId);
  const { data: taskStats = [] } = useTeamProjectTaskStats(orgId);
  // Ensemble de travail : ouvertes + terminées depuis le début de la fenêtre.
  // Stable sur la durée de la visite, sinon la clé de cache changerait à
  // chaque rendu.
  const since = useMemo(() => startOfDay(subDays(new Date(), TEAM_STATS_WINDOW_DAYS)).toISOString(), []);
  const { data: tasks = [] } = useTeamTaskWorkingSet(orgId, since);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [planning, setPlanning] = useState(false);
  const [openKrs, setOpenKrs] = useState<ReadonlySet<string>>(new Set());

  const team = teams.find((tm) => tm.id === teamId);
  const teamMemberships = useMemo(() => memberships.filter((m) => m.teamId === teamId), [memberships, teamId]);
  const teamProjects = useMemo(() => (team ? teamProjectsOf(team, projects) : []), [team, projects]);
  const activeProjects = teamProjects.filter((p) => !p.archivedAt);
  const teamOkrs = useMemo(() => (team ? teamOkrsOf(team, okrs) : []), [team, okrs]);
  const projectIds = useMemo(() => new Set(teamProjects.map((p) => p.id)), [teamProjects]);
  const activeIds = useMemo(() => new Set(teamProjects.filter((p) => !p.archivedAt).map((p) => p.id)), [teamProjects]);
  const stats = useMemo(() => computeTeamStats(tasks, activeIds), [tasks, activeIds]);
  const teamMembers = useMemo(() => {
    const byId = new Map(members.map((m) => [m.userId, m]));
    return sortTeamMembers(
      teamMemberships.map((m) => byId.get(m.userId)).filter((m): m is OrgMember => !!m),
      teamMemberships,
    );
  }, [members, teamMemberships]);

  const { t: ta } = useT('orgAdmin');
  const backLink = (
    <OrgBreadcrumb
      items={[
        { label: ta('ui.crumbTeams'), to: orgSectionPath('teams') },
        { label: team?.name ?? t('teamPage.back') },
      ]}
    />
  );

  if (loadingTeams) return <OrgTabSkeleton label={ta('page.tabLoading')} />;
  if (!team) {
    return (
      <div className="space-y-3">
        {backLink}
        <MissingTeam failed={teamsFailed} onRetry={() => void retryTeams()} />
      </div>
    );
  }

  const canManage = canManageTeam(team, teamMemberships, currentUserId, isAdmin);
  // Même chiffre que la carte d'équipe (serveur, projets actifs).
  const overdue = teamOverdueCount(team, projects, taskStats);
  const showFigures = canReadTeamFigures(teamMemberships, currentUserId, isAdmin);
  const canDelete = isAdmin || team.createdBy === currentUserId;
  const openByProject = new Map<string, number>();
  for (const task of tasks) {
    if (!task.completed) openByProject.set(task.projectId, (openByProject.get(task.projectId) ?? 0) + 1);
  }
  const toggleKrs = (okrId: string) =>
    setOpenKrs((prev) => {
      const next = new Set(prev);
      if (next.has(okrId)) next.delete(okrId);
      else next.add(okrId);
      return next;
    });

  return (
    <div className="space-y-6">
      {backLink}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] items-start">
        <div className={`${cardClass} overflow-hidden`}>
            <header className="p-6 border-b border-[rgb(var(--color-border))]">
              <div className="flex flex-wrap items-start gap-4">
                <span className="mt-2.5 w-4 h-4 rounded-full shrink-0" style={{ backgroundColor: projectColorHex(team.color) }} aria-hidden="true" />
                <div className="flex-1 min-w-0 md:min-w-[14rem]">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <h2 className="text-2xl font-bold tracking-tight text-[rgb(var(--color-text-primary))] break-words">{team.name}</h2>
                    <TeamAvatars people={teamMembers} />
                  </div>
                  <p className="mt-0.5 text-sm text-[rgb(var(--color-text-muted))]">
                    {tp('team.memberCount', teamMemberships.length)} · {tp('team.projectCount', activeProjects.length)}
                    {/* Maquette 294 : sur mobile, les chiffres dans la ligne de méta. */}
                    {showFigures && teamProjects.length > 0 && (
                      <span className="md:hidden">
                        {' · '}{tp('teamPage.openTasks', stats.open)}
                        {overdue > 0 && <span className="text-[rgb(var(--color-danger-text))]">{' · '}{overdue} {t('teamPage.statOverdue').toLocaleLowerCase()}</span>}
                      </span>
                    )}
                  </p>
                  {team.description ? (
                    <p className="mt-3 text-sm text-[rgb(var(--color-text-secondary))] whitespace-pre-line">{team.description}</p>
                  ) : (
                    <>
                    <p className="max-md:hidden mt-3 text-sm italic text-[rgb(var(--color-text-muted))]">
                      {t('teamPage.noDescription')}
                    </p>
                    {/* Maquette 292 : une invitation, plus une phrase en italique. */}
                    {canManage && (
                      <button type="button" onClick={() => setEditing(true)} className="md:hidden mt-2 min-h-touch text-sm font-medium text-[rgb(var(--color-accent))]">
                        + {t('teamPage.addDescription')}
                      </button>
                    )}
                    </>
                  )}
                </div>
                {/* Maquette 291 : sur mobile, un menu « … » au lieu de trois icônes au repos. */}
                <DropdownMenu>
                  <DropdownMenuTrigger
                    aria-label={t('team.optionsAria', { name: team.name })}
                    className="md:hidden w-10 h-10 -mr-2 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-secondary))]"
                  >
                    <MoreHorizontal size={20} aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuItem onClick={() => setPlanning(true)}><CalendarPlus size={14} aria-hidden="true" /> {ta('ui.event.open')}</DropdownMenuItem>
                    {canManage && <DropdownMenuItem onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true" /> {t('teamPage.edit')}</DropdownMenuItem>}
                    {canDelete && (
                      <DropdownMenuItem onClick={() => setDeleting(true)} className="text-red-500 focus:text-red-500">
                        <Trash2 size={14} className="text-red-500" aria-hidden="true" /> {t('team.menu.delete')}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                <div className="max-md:hidden flex gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPlanning(true)}
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]"
                  >
                    <CalendarPlus size={15} aria-hidden="true" />
                    <span className="hidden sm:inline">{ta('ui.event.open')}</span>
                    <span className="sr-only sm:hidden">{ta('ui.event.open')}</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      aria-label={t('teamPage.edit')}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]"
                    >
                      <Pencil size={15} aria-hidden="true" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleting(true)}
                      aria-label={t('team.deleteAria', { name: team.name })}
                      className="w-9 h-9 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <TeamHeaderStats teamId={team.id} visible={showFigures} hasProjects={teamProjects.length > 0} open={stats.open} overdue={overdue} />
            </header>

          <TeamTasksSection
            tasks={tasks}
            projects={activeProjects}
            members={members}
            rowClass={rowClass}
          />

          <TeamPageBlock id="projects" title={t('teamPage.projectsTitle')} count={activeProjects.length}>
            {activeProjects.length === 0 ? (
              <p className="px-5 py-3 text-sm text-[rgb(var(--color-text-muted))]">{t('teamPage.projectsEmpty')}</p>
            ) : (
              <ul className={listClass}>
                {activeProjects.map((p) => (
                  <li key={p.id}>
                    <Link to={buildOrgLink('projects', { project: p.id })} className={rowClass}>
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: projectColorHex(p.color) }} aria-hidden="true" />
                      <span className="flex-1 truncate text-[15px] font-medium text-[rgb(var(--color-text-primary))]">{p.name}</span>
                      <span className="text-sm text-[rgb(var(--color-text-muted))] shrink-0">
                        {tp('teamPage.openTasks', openByProject.get(p.id) ?? 0)}
                      </span>
                      <ChevronRight size={14} className="text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            {teamProjects.length > activeProjects.length && (
              <p className="px-5 pb-2 text-sm text-[rgb(var(--color-text-muted))]">
                {tp('teamPage.archivedProjects', teamProjects.length - activeProjects.length)}
              </p>
            )}
          </TeamPageBlock>

          <TeamPageBlock id="okr" title={t('teamPage.okrTitle')} count={teamOkrs.length}>
            {teamOkrs.length === 0 ? (
              <p className="px-5 py-3 text-sm text-[rgb(var(--color-text-muted))]">{t('teamPage.okrEmpty')}</p>
            ) : (
              <ul className={listClass}>
                {teamOkrs.map((o) => {
                  const pct = okrRatioPercent(o.keyResults, okrExec.links, okrExec.statsById);
                  const open = openKrs.has(o.id);
                  const krListId = `team-okr-krs-${o.id}`;
                  return (
                    <li key={o.id}>
                      <Link to={orgSectionPath('okr')} className={rowClass}>
                        <span className="flex-1 min-w-0 md:truncate text-[15px] font-medium text-[rgb(var(--color-text-primary))]">{o.title}</span>
                        <div
                          className="w-24 sm:w-40 h-2 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden shrink-0"
                          role="progressbar"
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={t('teamPage.okrProgressAria', { title: o.title })}
                        >
                          <div className="h-full rounded-full bg-[rgb(var(--color-accent-solid))] md:bg-[var(--tc)]" style={{ width: `${pct}%`, '--tc': projectColorHex(team.color) } as CSSProperties} />
                        </div>
                        <span className="w-12 text-right text-sm font-medium tabular-nums text-[rgb(var(--color-text-muted))] shrink-0">{pct} %</span>
                      </Link>
                      <div className="px-5 pb-2">
                        <button
                          type="button"
                          onClick={() => toggleKrs(o.id)}
                          aria-expanded={open}
                          aria-controls={krListId}
                          className="inline-flex items-center gap-1 rounded-md border border-[rgb(var(--color-border))] px-2 py-0.5 min-h-7 text-xs font-medium text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]"
                        >
                          {open ? <ChevronUp size={12} aria-hidden="true" /> : <ChevronDown size={12} aria-hidden="true" />}
                          {open ? t('teamPage.hideKrs') : t('teamPage.showKrs')}
                        </button>
                      </div>
                      {open && (
                        <ul id={krListId} className="pb-3">
                          {o.keyResults.length === 0 ? (
                            <li className="pl-10 pr-5 py-2 text-sm text-[rgb(var(--color-text-muted))]">{t('teamPage.krEmpty')}</li>
                          ) : (
                            o.keyResults.map((kr) => {
                              const krPct = Math.round(effectiveKrRatio(kr, okrExec.links, okrExec.statsById) * 100);
                              return (
                                <li key={kr.id} className="flex items-center gap-3 pl-10 pr-5 py-2">
                                  <span className="flex-1 truncate text-sm text-[rgb(var(--color-text-secondary))]">{kr.title}</span>
                                  <div
                                    className="w-20 sm:w-32 h-2 rounded-full bg-[rgb(var(--color-hover))] overflow-hidden shrink-0"
                                    role="progressbar"
                                    aria-valuenow={krPct}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-label={t('teamPage.okrProgressAria', { title: kr.title })}
                                  >
                                    <div className="h-full rounded-full opacity-60" style={{ width: `${krPct}%`, backgroundColor: projectColorHex(team.color) }} />
                                  </div>
                                  <span className="w-20 text-right text-sm tabular-nums text-[rgb(var(--color-text-muted))] shrink-0">
                                    {kr.currentValue} / {kr.targetValue}
                                    {kr.unit ? ` ${kr.unit}` : ''}
                                  </span>
                                </li>
                              );
                            })
                          )}
                        </ul>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </TeamPageBlock>
        </div>

        <aside className={`${cardClass} p-6`} aria-labelledby="team-people-title">
          <TeamMembersPanel
            titleId="team-people-title"
            titleClass={headingClass}
            orgId={orgId}
            team={team}
            members={members}
            memberships={teamMemberships}
            currentUserId={currentUserId}
            canManage={canManage}
          />
        </aside>
      </div>

      {teamProjects.length > 0 && (
        <TeamWorkloadSection orgId={orgId} tasks={tasks} projectIds={projectIds} members={teamMembers} currentUserId={currentUserId} />
      )}

      {editing && (
        <EditTeamModal
          orgId={orgId}
          team={team}
          members={members}
          memberships={teamMemberships}
          currentUserId={currentUserId}
          onClose={() => setEditing(false)}
        />
      )}

      {planning && (
        <Suspense fallback={null}>
          <TeamEventDialog
            open
            onClose={() => setPlanning(false)}
            members={members}
            currentUserId={currentUserId}
            isAdmin={isAdmin}
            defaultParticipantIds={teamMemberships.map((m) => m.userId)}
            color={team.color}
          />
        </Suspense>
      )}

      {deleting && (
        <DeleteTeamDialog orgId={orgId} team={team} teams={teams} onClose={() => setDeleting(false)} />
      )}
    </div>
  );
};

export default TeamPage;
