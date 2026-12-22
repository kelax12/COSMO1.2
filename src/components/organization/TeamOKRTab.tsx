import { OrgEmptyState } from './OrgPagePrimitives';
import { OrgTabSkeleton } from './OrgLoadingSkeletons';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { OkrIcon } from '@/components/icons/cosmo-icons';
import {
  useTeamOKRs,
  useUpdateTeamKR,
  usePostKRCheckin,
  useDeleteTeamOKR,
  useKRProjects,
  type TeamOKR,
  type TeamKeyResult,
} from '@/modules/team-okrs';
import { useOrgTeams } from '@/modules/org-teams';
import { useTeamCategories } from '@/modules/team-categories';
import { useTeamProjects, useTeamProjectTaskStats } from '@/modules/team-projects';
import { getColorHex } from '@/lib/category-colors';
import TeamOKRModal from './TeamOKRModal';
import DeleteTeamOkrConfirm from './DeleteTeamOkrConfirm';
import TeamOKRCard from './TeamOKRCard';
import TeamTrashDialog from './TeamTrashDialog';
import { filterOkrs, okrsForPeriod, OKR_PERIODS, OKR_STATES, type OkrPeriod, type OkrState } from './okr-filters.helpers';
import OkrFilterBar from './OkrFilterBar';
import { useUrlFilters, anId, oneOf } from './use-url-filters';
import { useAuth } from '@/modules/auth/AuthContext';
import { readEntityParam } from './deep-link.helpers';
import { useMyOrgPermissions, useOrgMembers } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { todayKeyInTz } from '@/lib/timezone';
import { PermissionGate, usePermissionHints } from './permission-hints';

interface TeamOKRTabProps {
  orgId: string;

}

// Filtres équipe · porteur · état (audit), dans l'URL : un lien
// partage ce qu'on voit. Hors composant pour garder des spécifications stables.
const OKR_FILTER_SPECS = {
  team: { param: 'oTeam', defaultValue: '', parse: (raw: string) => (raw === 'org' ? 'org' : anId('')(raw) ?? '') },
  person: { param: 'oPerson', defaultValue: '', parse: (raw: string) => anId('')(raw) ?? '' },
  state: { param: 'oState', defaultValue: '' as OkrState | '', parse: oneOf<OkrState | ''>(['', ...OKR_STATES], '') },
  period: { param: 'oPeriod', defaultValue: 'current' as OkrPeriod, parse: oneOf<OkrPeriod>(OKR_PERIODS, 'current') },
};

// Résout une couleur : hex tel quel, sinon nom → hex (parité mode perso).
const resolveColor = (color: string) => (color.startsWith('#') ? color : getColorHex(color));

/** Ce que la période écarte est annoncé : rien ne disparaît sans qu'on le sache. */
const OutOfPeriodNotice = ({ count, onShowAll }: { count: number; onShowAll: () => void }) => {
  const { t, tp } = useT('portfolio');
  if (count === 0) return null;
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-2 text-xs text-[rgb(var(--color-text-muted))]" role="status">
      {tp('lot6Okr.outOfPeriod', count)}
      <button type="button" onClick={onShowAll} className="max-md:min-h-touch font-semibold text-[rgb(var(--color-accent))] hover:underline">
        {t('lot6Okr.showAll')}
      </button>
    </p>
  );
};

const TeamOKRTab = ({ orgId }: TeamOKRTabProps) => {
  const { can } = useMyOrgPermissions(orgId);
  const hints = usePermissionHints(orgId);
  const { t: tOrgAdmin } = useT('orgAdmin');
  const [showCreate, setShowCreate] = useState(false);
  const [editingOKR, setEditingOKR] = useState<TeamOKR | null>(null);
  const [deletingOKR, setDeletingOKR] = useState<TeamOKR | null>(null);
  // `live` : c'est l'écran où l'on regarde les OKR (cf. useTeamOKRs).
  const { data: okrs = [], isLoading } = useTeamOKRs(orgId, { live: true });
  const { data: teams = [] } = useOrgTeams(orgId);
  const { data: categories = [] } = useTeamCategories(orgId);
  const updateKR = useUpdateTeamKR(orgId);
  const postCheckin = usePostKRCheckin(orgId);
  const deleteOKR = useDeleteTeamOKR(orgId);
  // Exécution (mig. 160) : KR reliés à des projets, avancement serveur.
  const { data: krLinks = [] } = useKRProjects(orgId);
  const { data: allProjects = [] } = useTeamProjects(orgId);
  const { data: statsRows = [] } = useTeamProjectTaskStats(orgId);
  const { data: members = [] } = useOrgMembers(orgId);
  const statsById = useMemo(() => new Map(statsRows.map((r) => [r.projectId, r])), [statsRows]);
  const memberById = useMemo(() => new Map(members.map((m) => [m.userId, m])), [members]);
  const { user } = useAuth();
  const { values: okrFilters, setFilters: setOkrFilters } = useUrlFilters(OKR_FILTER_SPECS);
  // Lien profond `?okr=<id>` (recherche globale, mig. 191) : la carte est
  // amenée à l'écran et soulignée.
  const [searchParams, setSearchParams] = useSearchParams();
  const focusedOkrId = readEntityParam(searchParams, 'okr');
  const openOkr = (okrId: string) => {
    const next = new URLSearchParams(searchParams);
    next.set('okr', okrId);
    setSearchParams(next, { replace: true });
  };

  // ── Filtre + gestion des catégories (UI identique au mode perso) ────
  // `team_categories` est hiérarchique depuis la mig. 148 : le filtre cascade
  // désormais réellement sur les sous-catégories (cf. CategoryFilterBar).
  // Une seule catégorie choisie dans la pastille de filtre ; le filtre couvre
  // aussi ses sous-catégories.
  const [categoryFilter, setCategoryFilter] = useState('');
  const categoryOptions = useMemo(() => {
    const out: { id: string; name: string; color: string; depth: number }[] = [];
    const walk = (parentId: string | null, depth: number) => {
      for (const c of categories.filter((x) => (x.parentId ?? null) === parentId)) {
        out.push({ id: c.id, name: c.name, color: resolveColor(c.color), depth });
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }, [categories]);
  const activeCategoryIds = useMemo(() => {
    const ids = new Set<string>();
    if (!categoryFilter) return ids;
    const add = (id: string) => {
      ids.add(id);
      for (const c of categories) if (c.parentId === id && !ids.has(c.id)) add(c.id);
    };
    add(categoryFilter);
    return ids;
  }, [categoryFilter, categories]);

  const teamName = (id: string) => teams.find((x) => x.id === id)?.name ?? tOrgAdmin('okrTab.fallbackTeam');
  const teamColor = (id: string) => teams.find((x) => x.id === id)?.color;
  // Couleur d'une catégorie par son id (badge coloré, parité mode perso).
  const colorById = useMemo(() => {
    const m = new Map<string, { name: string; color: string }>();
    for (const c of categories) m.set(c.id, { name: c.name, color: resolveColor(c.color) });
    return m;
  }, [categories]);

  const setCurrent = (kr: TeamKeyResult, value: number) =>
    updateKR.mutate({ krId: kr.id, input: { currentValue: value } });

  // Filtrage par catégories actives, par id — plus de détour par le nom
  // depuis que `team_okrs.category_id` est un vrai FK (mig. 148).
  const today = todayKeyInTz();
  const matchingOKRs = useMemo(() => {
    const byCategory = activeCategoryIds.size === 0 ? okrs : okrs.filter((o) => !!o.categoryId && activeCategoryIds.has(o.categoryId));
    return filterOkrs(byCategory, okrFilters, krLinks, statsById);
  }, [okrs, activeCategoryIds, okrFilters, krLinks, statsById]);
  // La période se compte à part : ce qu'elle écarte est ANNONCÉ sous la liste,
  // un objectif ne disparaît jamais sans qu'on le sache.
  const visibleOKRs = useMemo(
    () => okrsForPeriod(matchingOKRs, okrFilters.period, today, krLinks, statsById),
    [matchingOKRs, okrFilters.period, today, krLinks, statsById],
  );
  const outOfPeriod = matchingOKRs.length - visibleOKRs.length;
  const clearFilters = (period: OkrPeriod) => {
    setCategoryFilter('');
    setOkrFilters({ team: '', person: '', state: '', period });
  };

  // L'objectif demandé par l'URL : un filtre de catégorie qui le cacherait est
  // levé, puis on l'amène à l'écran une fois les données arrivées.
  const focusedLoaded = !!focusedOkrId && okrs.some((o) => o.id === focusedOkrId);
  const focusedHidden = focusedLoaded && !visibleOKRs.some((o) => o.id === focusedOkrId);
  useEffect(() => {
    if (!focusedHidden) return;
    setCategoryFilter('');
    setOkrFilters({ team: '', person: '', state: '', period: 'all' });
  }, [focusedHidden, setOkrFilters]);
  useEffect(() => {
    if (!focusedLoaded || focusedHidden) return;
    document.getElementById(`okr-${focusedOkrId}`)?.scrollIntoView({ block: 'center' });
  }, [focusedLoaded, focusedHidden, focusedOkrId]);

  if (isLoading) {
    // Squelette (reco UI n° 47) : la forme de l'écran, pas une phrase.
    return <OrgTabSkeleton label={tOrgAdmin('okrTab.loading')} />;
  }

  return (
    <div className="space-y-4">
      {/* La catégorie se filtre dans la barre de pastilles ci-dessous ;
          sa gestion vit dans Paramètres → Catégories (M13). */}
      <div className="flex items-start justify-end gap-3 flex-wrap">
        <PermissionGate reason={hints.deniedReason('okr.create')}>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            data-guide-id="okr-new"
            // Maquette 259 : sur mobile, un « + » seul, nommé pour les lecteurs d'écran.
            aria-label={tOrgAdmin('okrTab.newObjective')}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 h-9 max-md:w-9 max-md:px-0 max-md:rounded-xl px-3 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-sm font-semibold text-[rgb(var(--color-accent-solid-foreground))] shadow-sm transition-colors"
          >
            <Plus size={15} aria-hidden="true" /> <span className="max-md:hidden">{tOrgAdmin('okrTab.newObjective')}</span>
          </button>
        </PermissionGate>
      </div>

      {/* Filtres et corbeille des objectifs (mig. 193). */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <OkrFilterBar
          filters={okrFilters}
          setFilters={setOkrFilters}
          teams={teams}
          members={members}
          currentUserId={user?.id}
          categories={categoryOptions}
          category={categoryFilter}
          setCategory={setCategoryFilter}
          period={okrFilters.period}
          setPeriod={(period) => setOkrFilters({ period })}
        />
        <TeamTrashDialog orgId={orgId} projects={allProjects} members={members} />
      </div>

      {okrs.length === 0 ? (
        <OrgEmptyState
          Icon={OkrIcon}
          title={tOrgAdmin('okrTab.empty')}
          body={can['okr.create'] ? tOrgAdmin('okrTab.emptyManager') : tOrgAdmin('okrTab.emptyMember')}
          action={can['okr.create'] ? (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))] text-sm font-semibold"
            >
              <Plus size={15} aria-hidden="true" /> {tOrgAdmin('okrTab.newObjective')}
            </button>
          ) : undefined}
        />
      ) : visibleOKRs.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{tOrgAdmin('okrTab.emptyCategory')}</p>
          <button
            type="button"
            onClick={() => clearFilters('all')}
            className="mt-2 text-xs font-semibold text-blue-500 hover:text-blue-600"
          >
            {tOrgAdmin('okrTab.seeAll')}
          </button>
        </div>
      ) : (
        visibleOKRs.map((okr) => (
          <TeamOKRCard
            key={okr.id}
            okr={okr}
            okrs={okrs}
            links={krLinks}
            statsById={statsById}
            category={okr.categoryId ? colorById.get(okr.categoryId) : undefined}
            teamName={teamName}
            teamColor={teamColor}
            editDeniedReason={hints.deniedReason('okr.create')}
            deleteDeniedReason={hints.deniedReason('okr.delete')}
            highlighted={focusedOkrId === okr.id}
            onEdit={() => setEditingOKR(okr)}
            onDelete={() => setDeletingOKR(okr)}
            onCommitKR={setCurrent}
            onSetKRHealth={(kr, status, value) => postCheckin.mutate({ krId: kr.id, value, status })}
            onOpenOkr={openOkr}
            personOf={(id) => memberById.get(id)}
          />
        ))
      )}

      <OutOfPeriodNotice count={outOfPeriod} onShowAll={() => setOkrFilters({ period: 'all' })} />

      {showCreate && (
        <TeamOKRModal orgId={orgId} onClose={() => setShowCreate(false)} />
      )}
      {deletingOKR && (
        <DeleteTeamOkrConfirm
          orgId={orgId}
          okr={deletingOKR}
          okrs={okrs}
          pending={deleteOKR.isPending}
          onConfirm={() => deleteOKR.mutate(deletingOKR.id, { onSuccess: () => setDeletingOKR(null) })}
          onCancel={() => setDeletingOKR(null)}
        />
      )}
      {editingOKR && (
        <TeamOKRModal
          orgId={orgId}
          editingOKR={editingOKR}
          onClose={() => setEditingOKR(null)}
          onDelete={hints.deniedReason('okr.delete') ? undefined : () => { setDeletingOKR(editingOKR); setEditingOKR(null); }}
        />
      )}
    </div>
  );
};

export default TeamOKRTab;
