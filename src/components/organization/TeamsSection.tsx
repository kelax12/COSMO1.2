import { LoadFailed, OrgEmptyState } from './OrgPagePrimitives';
import { OrgTabSkeleton } from './OrgLoadingSkeletons';
import { Suspense, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Plus, Trash2, Search, ChevronRight, MoreHorizontal, Pencil, Users, UsersRound } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useCreateTeamTask, useUpdateTeamTask, useTeamProjectTaskStats } from '@/modules/team-projects';
import { useTeamOKRs } from '@/modules/team-okrs';
import { useOkrExecution } from './use-okr-execution';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import {
  useOrgTeams,
  useOrgTeamMembers,
  type OrgTeam,
} from '@/modules/org-teams';
import type { OrgMember } from '@/modules/organizations';
import { useTeamProjects, type TeamProject } from '@/modules/team-projects';
import { OrgCreateBoundary, useOrgCreate } from './org-create.context';
import { PermissionGate, usePermissionHints } from './permission-hints';
import DeleteTeamDialog from './DeleteTeamDialog';
import { buildOrgLink, orgTeamPath } from './deep-link.helpers';
import {
  teamProjectsOf, teamOkrsOf, teamOverdueCount, averageOkrProgress, canManageTeam, canReadTeamFigures, sortTeamMembers,
} from './team-page.helpers';
import TeamAssignMenus, { AssignProjectDialog } from './TeamAssignMenus';
import TeamAvatars from './TeamAvatars';
import { EditTeamModal } from './CreateTeamModal';
import { normalize } from './pyramid.helpers';
import { useT, type Translator } from '@/i18n/useT';

interface TeamsSectionProps {
  orgId: string;
  members: OrgMember[];
  currentUserId?: string;
  isAdmin: boolean;
  /** Droit `team.create` (mig. 115) — remplace l'ancien « est manager ». */
  canCreateTeam: boolean;
}

/**
 * Audit « passage à l'échelle » : à cent équipes, la section
 * empilait cent cartes. Au-delà de ce seuil, la liste se replie et se cherche.
 */
const TEAMS_LIMIT = 6;
/** Responsables nommés sur la carte ; au-delà, « +N ». */
const LEADS_SHOWN = 3;

/** « Marie, Jean, vous », puis « +N ». */
const leadsTextOf = (t: Translator<'org'>['t'], leads: OrgMember[], me?: string) => {
  const names = leads.slice(0, LEADS_SHOWN).map((m) => (m.userId === me ? t('common.youBadge') : m.displayName)).join(', ');
  return leads.length > LEADS_SHOWN ? t('team.leadsMore', { names, count: leads.length - LEADS_SHOWN }) : names;
};

/** Un chiffre de la carte, en grand ; `to` mène à la liste filtrée. */
const Figure = ({ label, value, to, aria, danger }: { label: string; value: string; to?: string; aria?: string; danger?: boolean }) => (
  <div className="flex flex-col-reverse justify-end">
    <dt className="text-label text-[rgb(var(--color-text-muted))]">{label}</dt>
    <dd className={`text-2xl font-bold tabular-nums ${danger ? 'text-[rgb(var(--color-danger-text))]' : 'text-[rgb(var(--color-text-primary))]'}`}>
      {to ? (
        // Au-dessus du lien qui couvre la carte.
        <Link to={to} aria-label={aria} className="relative z-10 inline-flex min-w-8 max-md:min-h-touch max-md:min-w-[44px] items-center rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]">
          {value}
        </Link>
      ) : value}
    </dd>
  </div>
);

interface TeamCardFiguresProps {
  team: OrgTeam;
  visible: boolean;
  /** `null` : pas encore lu. */
  projectCount: number | null;
  overdue: number | null;
  /** `null` : pas encore lu. */
  okrs: { count: number; percent: number | null } | null;
}

/** Projets actifs, tâches en retard, OKR de l'équipe et leur avancement : chacun mène à sa liste. */
const TeamCardFigures = ({ team, visible, projectCount, overdue, okrs }: TeamCardFiguresProps) => {
  const { t } = useT('org');
  if (!visible) return <p className="mt-3 text-xs text-[rgb(var(--color-text-muted))]">{t('lot6Teams.restricted')}</p>;
  return (
    <dl className="mt-4 grid grid-cols-3 gap-2">
      <Figure
        label={t('lot6Teams.projects')}
        value={projectCount === null ? '…' : String(projectCount)}
        to={projectCount === null ? undefined : buildOrgLink('projects', undefined, { fTeam: team.id })}
        aria={t('lot6Teams.projectsAria', { count: projectCount ?? 0, team: team.name })}
      />
      <Figure
        label={t('lot6Teams.overdue')}
        value={overdue === null ? '…' : String(overdue)}
        danger={!!overdue}
        to={overdue === null ? undefined : buildOrgLink('tasks', undefined, { fTeam: team.id, fStatus: 'overdue' })}
        aria={t('lot6Teams.overdueAria', { count: overdue ?? 0, team: team.name })}
      />
      <Figure
        label={t('lot6Teams.okr')}
        value={okrs ? String(okrs.count) : '…'}
        to={!okrs?.count ? undefined : buildOrgLink('okr', undefined, { oTeam: team.id })}
        aria={t('lot6Teams.okrAria', { count: okrs?.count ?? 0, percent: okrs?.percent ?? 0, team: team.name })}
      />
    </dl>
  );
};

// Fiche de tâche : chargée seulement quand « Assigner une tâche » est choisi.
const TeamTaskModal = lazyWithRetry(() => import('./TeamTaskModal'));

/**
 * Équipes transverses de l'entreprise, section `/entreprise/teams`. Une carte
 * par équipe, qui ouvre sa page (`/entreprise/teams/:id`) : description,
 * responsables, membres, projets, OKR, statistiques. La gestion des membres
 * vit sur cette page (`TeamMembersPanel`), plus dans la liste.
 */
/** Nombre d'OKR d'une équipe et leur avancement moyen. */
const okrFigures = (own: Parameters<typeof averageOkrProgress>[0], exec: Parameters<typeof averageOkrProgress>[1]) => ({ count: own.length, percent: averageOkrProgress(own, exec) });

const TeamsSection = ({ orgId, members, currentUserId, isAdmin, canCreateTeam }: TeamsSectionProps) => {
  const { t, tp } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const create = useOrgCreate();
  const hints = usePermissionHints(orgId);

  // C-40 : sans `isLoading`, l'écran affirme une absence qu'il ne connaît pas encore
  // (la valeur par défaut `[]` se lit comme un compte vide).
  const { data: teams = [], isLoading: loadingTeams, isLoadingError: teamsFailed, refetch: retryTeams } = useOrgTeams(orgId);
  const { data: memberships = [] } = useOrgTeamMembers(orgId);
  const { data: projects = [], isLoading: loadingProjects } = useTeamProjects(orgId);
  // Chiffres des cartes : une lecture par organisation, jamais une par équipe.
  const { data: taskStats } = useTeamProjectTaskStats(orgId);
  const { data: okrs } = useTeamOKRs(orgId);
  const okrExec = useOkrExecution(orgId);
  // M5 : la suppression passe par une modale d'impact, jamais par un confirm().
  const [teamToDelete, setTeamToDelete] = useState<OrgTeam | null>(null);
  const [teamQuery, setTeamQuery] = useState('');
  const [showAllTeams, setShowAllTeams] = useState(false);
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [taskForTeam, setTaskForTeam] = useState<OrgTeam | null>(null);
  const [projectForTeam, setProjectForTeam] = useState<{ team: OrgTeam; project: TeamProject } | null>(null);
  const navigate = useNavigate();
  const createTask = useCreateTeamTask(orgId);
  const updateTask = useUpdateTeamTask(orgId);

  const teamsSearchable = teams.length > TEAMS_LIMIT;
  const q = normalize(teamQuery.trim());
  const matchingTeams = teamsSearchable && q
    ? teams.filter((tm) => normalize(tm.name).includes(q) || normalize(tm.description ?? '').includes(q))
    : teams;
  // Une recherche montre tous ses résultats : la couper à six cacherait
  // précisément l'équipe qu'on cherche.
  const shownTeams = showAllTeams || q ? matchingTeams : matchingTeams.slice(0, TEAMS_LIMIT);
  const hiddenTeams = matchingTeams.length - shownTeams.length;
  const memberById = new Map(members.map((m) => [m.userId, m]));
  const editingTeam = teams.find((tm) => tm.id === editingTeamId);

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-sm font-bold text-[rgb(var(--color-text-primary))]">
          {t('team.sectionTitle', { count: teams.length })}
        </h2>
        <PermissionGate reason={hints.deniedReason('team.create')}>
          <button
            type="button"
            onClick={() => create.openTeam()}
            data-guide-id="teams-new"
            className="inline-flex items-center gap-1.5 min-h-11 md:min-h-9 px-4 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] text-sm font-semibold"
          >
            <Plus size={14} aria-hidden="true" className="max-md:w-5 max-md:h-5" /> <span className="max-md:sr-only">{t('team.add')}</span>
          </button>
        </PermissionGate>
      </div>


      {loadingTeams ? (
        <OrgTabSkeleton label={ta('page.tabLoading')} />
      ) : teamsFailed ? (
        <LoadFailed when message={ta('loadErrors.teams')} onRetry={() => void retryTeams()} />
      ) : teams.length === 0 ? (
        <OrgEmptyState
          Icon={UsersRound}
          title={ta('ui.empty.teamsTitle')}
          body={canCreateTeam ? t('team.emptyManager') : t('team.empty')}
          action={canCreateTeam ? (
            <button
              type="button"
              onClick={() => create.openTeam()}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] text-sm font-semibold"
            >
              <Plus size={15} aria-hidden="true" /> {t('team.add')}
            </button>
          ) : undefined}
        />
      ) : (
        <div className="space-y-3">
          {teamsSearchable && (
            <label className="relative block">
              <span className="sr-only">{t('team.searchTeams')}</span>
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
              <input
                type="search"
                value={teamQuery}
                onChange={(e) => setTeamQuery(e.target.value)}
                placeholder={t('team.searchTeams')}
                className="w-full h-10 pl-9 pr-3 text-sm rounded-xl border bg-[rgb(var(--color-surface))] border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
              />
            </label>
          )}
          {matchingTeams.length === 0 && (
            <p className="text-xs text-[rgb(var(--color-text-muted))] py-3">{t('team.noTeamMatch')}</p>
          )}
          <ul data-guide-id="teams-list" className="grid gap-3 max-md:gap-0 md:grid-cols-2 xl:grid-cols-3">
            {shownTeams.map((team) => {
              const teamMemberships = memberships.filter((m) => m.teamId === team.id);
              const leads = teamMemberships
                .filter((m) => m.isLead)
                .map((m) => memberById.get(m.userId))
                .filter((m): m is OrgMember => !!m);
              const projectCount = teamProjectsOf(team, projects).filter((p) => !p.archivedAt).length;
              const canManage = canManageTeam(team, teamMemberships, currentUserId, isAdmin);
              const canDelete = isAdmin || team.createdBy === currentUserId;
              const leadsText = leadsTextOf(t, leads, currentUserId);
              return (
                <li
                  key={team.id}
                  className="relative rounded-2xl max-md:rounded-none border max-md:border-0 max-md:border-b border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] max-md:bg-transparent p-5 max-md:px-1 [@media(hover:hover)]:hover:border-[rgb(var(--color-accent)/0.5)] transition-colors"
                >
                  <div className="flex items-center gap-2">
                    {/* La couleur CHOISIE à la création : la pastille prenait
                        la couleur d'accent, la même pour toutes les équipes. */}
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: team.color }}
                      aria-hidden="true"
                    />
                    {/* Le lien couvre toute la carte (`after:inset-0`) ; le
                        bouton de suppression passe au-dessus (`relative z-10`). */}
                    <Link
                      to={orgTeamPath(team.id)}
                      data-guide-item
                      className="text-lg font-bold text-[rgb(var(--color-text-primary))] flex-1 truncate after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[rgb(var(--color-accent))]"
                    >
                      {team.name}
                    </Link>
                    {/* Options. Suppression : admin ou créateur SEULEMENT, miroir
                        exact de la policy `org_teams_delete`. Un responsable
                        gère son équipe, il ne la supprime pas. */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={t('team.optionsAria', { name: team.name })}
                          className="max-md:hidden relative z-10 w-7 h-7 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))] data-[state=open]:bg-[rgb(var(--color-hover))] transition-colors"
                        >
                          <MoreHorizontal size={15} aria-hidden="true" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        {canManage && (
                          <DropdownMenuItem onClick={() => setEditingTeamId(team.id)}>
                            <Pencil size={14} aria-hidden="true" /> {t('team.menu.edit')}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => navigate(orgTeamPath(team.id))}>
                          <Users size={14} aria-hidden="true" /> {t('team.menu.members')}
                        </DropdownMenuItem>
                        <TeamAssignMenus
                          orgId={orgId}
                          team={team}
                          projects={projects}
                          onAssignProject={(project) => setProjectForTeam({ team, project })}
                          onNewProject={() => create.openProject({ defaultTeamId: team.id })}
                          onNewTask={() => setTaskForTeam(team)}
                        />
                        {canDelete && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => setTeamToDelete(team)}
                              className="text-red-500 focus:text-red-500 focus:bg-red-500/10"
                            >
                              <Trash2 size={14} className="text-red-500" aria-hidden="true" /> {t('team.menu.delete')}
                            </DropdownMenuItem>
                          </>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <ChevronRight size={15} className="text-[rgb(var(--color-text-muted))] shrink-0" aria-hidden="true" />
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-label text-[rgb(var(--color-text-muted))]">
                    <span className="truncate">
                      {leads.length > 0 ? t('lot6Teams.lead', { names: leadsText }) : t('teamPage.noLead')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <Link
                      to={buildOrgLink('members', undefined, { dirTeam: team.id })}
                      aria-label={t('lot6Teams.membersAria', { members: tp('team.memberCount', teamMemberships.length), team: team.name })}
                      className="relative z-10 inline-flex items-center max-md:min-h-touch rounded hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
                    >
                      {tp('team.memberCount', teamMemberships.length)}
                    </Link>
                  </p>
                  <TeamAvatars className="mt-3" people={sortTeamMembers(teamMemberships.map((m) => memberById.get(m.userId)).filter((m): m is OrgMember => !!m), teamMemberships)} />
                  {team.description && (
                    <p className="mt-2 text-label text-[rgb(var(--color-text-secondary))] line-clamp-2">{team.description}</p>
                  )}
                  <TeamCardFigures
                    team={team}
                    visible={canReadTeamFigures(teamMemberships, currentUserId, isAdmin)}
                    projectCount={loadingProjects ? null : projectCount}
                    overdue={taskStats && !loadingProjects ? teamOverdueCount(team, projects, taskStats) : null}
                    okrs={okrs ? okrFigures(teamOkrsOf(team, okrs), okrExec) : null}
                  />
                </li>
              );
            })}
          </ul>
          {!q && teams.length > TEAMS_LIMIT && (
            <button
              type="button"
              onClick={() => setShowAllTeams((v) => !v)}
              aria-expanded={showAllTeams}
              className="w-full py-2 text-sm font-medium rounded-xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] transition-colors"
            >
              {showAllTeams ? t('team.showFewerTeams') : tp('team.showMoreTeams', hiddenTeams)}
            </button>
          )}
        </div>
      )}
      {projectForTeam && (
        <AssignProjectDialog
          orgId={orgId}
          {...projectForTeam}
          orgMemberCount={members.length}
          onClose={() => setProjectForTeam(null)}
        />
      )}
      {taskForTeam && (
        <Suspense fallback={null}>
          <TeamTaskModal
            isCreating
            projects={teamProjectsOf(taskForTeam, projects).filter((p) => !p.archivedAt)}
            members={members}
            onCreate={(input) => createTask.mutateAsync(input)}
            onUpdate={(taskId, input) => updateTask.mutateAsync({ taskId, input })}
            onClose={() => setTaskForTeam(null)}
            canEditDependencies={isAdmin}
          />
        </Suspense>
      )}
      {editingTeam && (
        <EditTeamModal
          orgId={orgId}
          team={editingTeam}
          members={members}
          memberships={memberships.filter((m) => m.teamId === editingTeam.id)}
          currentUserId={currentUserId}
          onClose={() => setEditingTeamId(null)}
        />
      )}
      {teamToDelete && (
        <DeleteTeamDialog
          orgId={orgId}
          team={teamToDelete}
          teams={teams}
          onClose={() => setTeamToDelete(null)}
        />
      )}
    </div>
  );
};

// Frontière du formulaire unique de création (org-create.context) : posée par
// chaque écran qui crée, pas par la page, dont le chunk a un cliquet.
const TeamsSectionWithCreate = (props: TeamsSectionProps) => (
  <OrgCreateBoundary orgId={props.orgId}>
    <TeamsSection {...props} />
  </OrgCreateBoundary>
);

export default TeamsSectionWithCreate;
