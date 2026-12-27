import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router';
import { format } from 'date-fns';
import {
  Shield, UserRound, MoreVertical, ShieldCheck,
  ListTodo, CalendarDays, TrendingUp, ClipboardList, ChevronDown, BadgeCheck } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@/components/ui/dropdown-menu';
import type { OrgMember, OrgRole } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import { buildOrgLink } from './deep-link.helpers';
import TeamColorDot from './TeamColorDot';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import RoleTerm from './RoleTerm';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import MemberAvatar from './MemberAvatar';
import MemberAccessBadge from './MemberAccessBadge';
import type { MemberTab } from './member-sheet.helpers';
import type { DirectoryRole } from './member-directory.filters';

// Un seul grade, administrateur ou membre (mig. 229) : tout le reste, ce sont
// les rôles personnalisés, affichés en pastilles à côté.
const BADGE_META = {
  admin: { labelKey: 'roles.adminShort', Icon: Shield, className: 'text-indigo-600 dark:text-indigo-400 bg-indigo-500/10' },
  member: { labelKey: 'roles.member', Icon: UserRound, className: 'text-slate-600 dark:text-slate-400 bg-slate-500/10' },
} as const;

const RoleBadge = ({ kind, help = true }: { kind: DirectoryRole; help?: boolean }) => {
  const { t } = useT('org');
  const { labelKey, Icon, className } = BADGE_META[kind];
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full max-md:!bg-transparent max-md:px-0 max-md:!text-[rgb(var(--color-text-secondary))] ${className}`}>
      <Icon size={11} aria-hidden="true" className="max-md:hidden" /> {help ? <RoleTerm term={kind}>{t(labelKey)}</RoleTerm> : t(labelKey)}
    </span>
  );
};

export interface MemberRowRights {
  isSelf: boolean;
  /** Admin et pas soi : le badge devient le menu de rôle. */
  canChangeRole: boolean;
  /** Admin, cible autre que soi : menu « … » (plus de supérieur hiérarchique, mig. 229). */
  isAbove: boolean;
  canAssign: boolean;
  canEditPermissions: boolean;
  /** « Gérer les rôles » (mig. 219), cible non admin. Ouvre le menu « … » même hors sous-arbre. */
  canAssignRole?: boolean;
}

/** Avatar de la ligne : 24 px dans le tableau, 38 px dans la liste du téléphone. */
const RowAvatar = ({ member }: { member: OrgMember }) => (
  <MemberAvatar avatar={member.avatar} name={member.displayName} size={useIsMobile() ? 38 : 24} />
);

/** Un rôle personnalisé actif du membre (mig. 219). */
export interface MemberRoleBadge {
  id: string;
  name: string;
  color: string;
  endsAt: string | null;
  /** Attribution qui porte ce rôle : la décocher la révoque. */
  assignmentId: string;
}

/** Un rôle personnalisé de l'organisation, proposé dans le menu de rôle. */
export interface MemberRoleOption {
  id: string;
  name: string;
  color: string;
}

interface MemberDirectoryRowProps {
  member: OrgMember;
  role: DirectoryRole;
  rights: MemberRowRights;
  /** Équipes du membre. */
  teams?: OrgTeam[];
  /** Tâches en retard ; `undefined` : hors périmètre ou pas encore lu, rien d'affiché. */
  overdue?: number;
  selectMode: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  onOpen: (tab: MemberTab) => void;
  onSetRole: (role: OrgRole) => void;
  onAssign: () => void;
  onEditPermissions: () => void;
  onAssignRole?: () => void;
  /** Rôles personnalisés actifs : une pastille chacun à côté du nom. */
  roleBadges?: MemberRoleBadge[];
  /** Rôles de l'organisation, cochables dans le menu de rôle (sans limite de durée). */
  roleOptions?: MemberRoleOption[];
  onToggleCustomRole?: (roleId: string, held: MemberRoleBadge | undefined) => void;
  /**
   * Gestes de cycle de vie (`useMemberLifecycle`, mig. 161) : accès et départ.
   * `null` quand l'appelant n'y a pas droit. Ils REMPLACENT l'ancien retrait
   * nu, qui ne transmettait rien (M10).
   */
  lifecycleItems?: ReactNode;
}

/** Colonnes d'une ligne : équipes, puis tâches en retard (lien vers la liste filtrée). */
const MemberRowFacts = ({ member: m, teams, overdue }: { member: OrgMember; teams: OrgTeam[]; overdue?: number }) => {
  const { t } = useT('org');
  const teamNames = teams.map((team) => team.name).join(', ');
  return (
    <>
      <p className="max-md:hidden w-44 shrink-0 flex items-center gap-1.5 text-xs text-[rgb(var(--color-text-secondary))]" title={teamNames || undefined}>
        {teams.length > 0 ? (
          <>
            <TeamColorDot color={teams[0].color} size={8} />
            <span className="truncate">{teamNames}</span>
          </>
        ) : (
          <span className="text-[rgb(var(--color-text-muted))]">{t('lot6Teams.rowNoTeam')}</span>
        )}
      </p>

      {overdue !== undefined && (
        <span className="md:w-24 shrink-0 text-right text-xs tabular-nums">
          {overdue > 0 ? (
            <Link
              to={buildOrgLink('tasks', undefined, { fAssignee: m.userId, fStatus: 'overdue' })}
              aria-label={t('lot6Teams.rowOverdueAria', { name: m.displayName, count: overdue })}
              className="inline-flex items-center justify-end max-md:min-h-touch font-semibold text-[rgb(var(--color-danger-text))] hover:underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              {t('lot6Teams.rowOverdue', { count: overdue })}
            </Link>
          ) : (
            <span className="max-md:hidden text-[rgb(var(--color-text-muted))]">{t('lot6Teams.rowOverdue', { count: 0 })}</span>
          )}
        </span>
      )}
    </>
  );
};

/** Ancre du guide sur SA ligne : c'est là qu'on ouvre sa propre fiche. */
const onlyIf = (isSelf: boolean, anchor: string) => (isSelf ? anchor : undefined);

/**
 * Une ligne de l'annuaire. Clic → fiche profil ; en mode sélection, clic →
 * coche. Le menu « … » reste réservé aux supérieurs hiérarchiques (#4).
 *
 * La pastille d'accès (`MemberAccessBadge`, suspendu ou accès borné) se
 * monte à côté du nom ; les gestes de cycle de vie ferment le menu « … ».
 */
const MemberDirectoryRow = ({
  member: m, role, rights, teams = [], overdue, selectMode, selected,
  onToggleSelect, onOpen, onSetRole, onAssign, onEditPermissions, onAssignRole, roleBadges = [], roleOptions = [], onToggleCustomRole, lifecycleItems,
}: MemberDirectoryRowProps) => {
  const { t } = useT('org');
  const { t: tOrgAdmin } = useT('orgAdmin');
  const hasMenu = rights.isAbove || rights.canAssignRole;
  const primary = () => (selectMode ? onToggleSelect() : onOpen('profile'));
  // Chaque entrée du menu « … » ouvre une surface modale (fiche, attribution,
  // droits, rôle). En se refermant, Radix rend le focus à son déclencheur APRÈS
  // que la modale l'a pris : il restait derrière le voile (mesuré
  // sur `AssignRoleDialog`, `a11y-keyboard-audit`). La modale porte le focus,
  // et le hook des modales le rendra à ce bouton en se fermant.
  const surfaceOpened = useRef(false);
  const opensSurface = (open: () => void) => () => { surfaceOpened.current = true; open(); };

  return (
    <div
      role="button"
      tabIndex={0} data-guide-id={onlyIf(rights.isSelf, 'members-me')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a,button,[role="menu"],input')) return;
        primary();
      }}
      onKeyDown={(e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) {
          e.preventDefault();
          primary();
        }
      }}
      aria-label={selectMode ? tOrgAdmin('directory.select.rowAria', { name: m.displayName }) : t('common.seeProfileOf', { name: m.displayName })}
      aria-pressed={selectMode ? selected : undefined}
      className={`flex items-center gap-3 min-h-11 max-md:min-h-[62px] py-1 px-3 max-md:px-0 md:h-10 md:py-0 max-md:border-b max-md:border-[rgb(var(--color-border-muted))] bg-[rgb(var(--color-surface))] max-md:bg-transparent cursor-pointer [@media(hover:hover)]:hover:border-indigo-400/60 [@media(hover:hover)]:hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500 border-[rgb(var(--color-border))] ${
        selected ? 'max-md:border-indigo-500 md:bg-indigo-500/10' : ''
      }`}
    >
      {selectMode && (
        <input
          type="checkbox"
          checked={selected}
          onChange={onToggleSelect}
          aria-label={tOrgAdmin('directory.select.rowAria', { name: m.displayName })}
          className="w-4 h-4 shrink-0 accent-indigo-600"
        />
      )}
      <RowAvatar member={m} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm max-md:text-body font-semibold max-md:font-medium text-[rgb(var(--color-text-primary))] truncate">{m.displayName}</p>
          {rights.isSelf && m.displayName !== t('common.youBadge') && (
            <span className="text-[10px] font-semibold px-1.5 py-0.5 max-md:px-0 rounded bg-[rgb(var(--color-hover))] max-md:bg-transparent max-md:text-label max-md:font-normal text-[rgb(var(--color-text-muted))]">
              {t('common.youBadge')}
            </span>
          )}
          <MemberAccessBadge member={m} />
          {roleBadges.length > 0 && (
            <span
              className="inline-flex items-center gap-1 shrink-0"
              role="img"
              aria-label={tOrgAdmin('customRoles.badgesAria', { names: roleBadges.map((r) => r.name).join(', ') })}
            >
              {roleBadges.map((r) => (
                <span
                  key={r.id}
                  title={r.endsAt
                    ? `${r.name} · ${tOrgAdmin('customRoles.assign.endsOn', { date: format(new Date(r.endsAt), 'd MMM yyyy', { locale: getDateLocale() }) })}`
                    : `${r.name} · ${tOrgAdmin('customRoles.assign.unlimited')}`}
                  className="w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: r.color }}
                />
              ))}
            </span>
          )}
        </div>
        {/* Sur mobile, les équipes (et le rôle quand il ne se change pas) sous le nom. */}
        <p className="md:hidden text-label text-[rgb(var(--color-text-muted))] truncate">
          {!rights.canChangeRole && `${t(BADGE_META[role].labelKey)} · `}
          {teams.map((team) => team.name).join(', ') || t('lot6Teams.rowNoTeam')}
        </p>
      </div>

      <MemberRowFacts member={m} teams={teams} overdue={overdue} />

      {/* Colonne de rôle à largeur fixe, pour que les lignes s'alignent. */}
      <span className="contents md:flex md:w-40 md:shrink-0 md:items-center md:min-w-0">
      {rights.canChangeRole && !selectMode ? (
        <span className="inline-flex items-center gap-0.5">
        <DropdownMenu>
          <DropdownMenuTrigger
            className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label={tOrgAdmin('directory.changeRoleAria', { name: m.displayName })}
          >
            {/* Le « ? » du terme est À CÔTÉ du bouton, jamais dedans. */}
            {/* Chevron (reco UI n° 23) : sans lui, rien ne dit que la
                pastille est un menu éditable sur place. */}
            {/* Le rôle CHOISI (rôle personnalisé) s'affiche ici ; « Membre »
                n'apparaît qu'à défaut. */}
            <span className="inline-flex items-center gap-0.5">
              {roleBadges.length > 0 ? (
                <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-primary))] max-w-28">
                  <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: roleBadges[0].color }} aria-hidden="true" />
                  <span className="truncate">{roleBadges.map((r) => r.name).join(', ')}</span>
                </span>
              ) : (
                <RoleBadge kind={role} help={false} />
              )}
              <ChevronDown size={12} aria-hidden="true" className="text-[rgb(var(--color-text-muted))]" />
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuRadioGroup
              value={m.role === 'admin' ? 'admin' : roleBadges[0]?.id ?? 'member'}
              onValueChange={(value) => {
                if (value === 'admin') { if (m.role !== 'admin') onSetRole('admin'); return; }
                if (value === 'member') {
                  if (m.role === 'admin') onSetRole('member');
                  else roleBadges.forEach((held) => onToggleCustomRole?.(held.id, held));
                  return;
                }
                if (value !== roleBadges[0]?.id) onToggleCustomRole?.(value, undefined);
              }}
            >
              <DropdownMenuRadioItem value="admin">{t('roles.admin')}</DropdownMenuRadioItem>
              <DropdownMenuRadioItem value="member">{t('roles.member')}</DropdownMenuRadioItem>
              {/* Jamais sur un admin, la base le refuse (mig. 219) : le repasser Membre d'abord. */}
              {rights.canAssignRole && roleOptions.map((r) => (
                <DropdownMenuRadioItem key={r.id} value={r.id}>
                  <span className="w-2 h-2 mr-2 rounded-full shrink-0" style={{ backgroundColor: r.color }} aria-hidden="true" />
                  <span className="truncate">{r.name}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
            {rights.canEditPermissions && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onEditPermissions}>
                  <ShieldCheck size={14} aria-hidden="true" />
                  {tOrgAdmin('directory.customizeRole')}
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <RoleTerm term={role} label={t(BADGE_META[role].labelKey)} className="max-md:hidden text-[rgb(var(--color-text-muted))]" />
        </span>
      ) : (
        <span className="max-md:hidden"><RoleBadge kind={role} /></span>
      )}

      </span>

      {!hasMenu && !selectMode && <span className="max-md:hidden w-8 shrink-0" aria-hidden="true" />}
      {hasMenu && !selectMode && (
        <DropdownMenu>
          <DropdownMenuTrigger
            data-guide-item
            className="w-8 h-8 max-md:w-11 max-md:h-11 shrink-0 rounded-lg flex items-center justify-center text-[rgb(var(--color-text-muted))] hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            aria-label={t('common.actionsFor', { name: m.displayName })}
          >
            <MoreVertical size={16} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-56"
            onCloseAutoFocus={(e) => {
              if (surfaceOpened.current) e.preventDefault();
              surfaceOpened.current = false;
            }}
          >
            {/* Icônes SANS classe de couleur : DropdownMenuItem applique déjà
                `text-muted-foreground` à tout svg qui n'en porte pas. Seul
                l'item destructeur reste coloré. Attribuer : seulement dans la
                portée d'assignation de l'appelant (mig. 115). */}
            {rights.isAbove && rights.canAssign && (
              <>
                <DropdownMenuItem onClick={opensSurface(onAssign)}>
                  <ClipboardList size={14} aria-hidden="true" />
                  {tOrgAdmin('directory.assignTask')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {rights.isAbove && (
              <>
                <DropdownMenuItem onClick={opensSurface(() => onOpen('tasks'))}>
                  <ListTodo size={14} aria-hidden="true" />
                  {tOrgAdmin('directory.seeTasks')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={opensSurface(() => onOpen('agenda'))} data-guide-id="member-open-agenda">
                  <CalendarDays size={14} aria-hidden="true" />
                  {tOrgAdmin('directory.seeAgenda')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={opensSurface(() => onOpen('contribution'))}>
                  <TrendingUp size={14} aria-hidden="true" />
                  {tOrgAdmin('directory.seeContribution')}
                </DropdownMenuItem>
              </>
            )}
            {rights.isAbove && (rights.canEditPermissions || (rights.canAssignRole && onAssignRole)) && <DropdownMenuSeparator />}
            {rights.canEditPermissions && (
              <DropdownMenuItem onClick={opensSurface(onEditPermissions)} data-guide-id="member-open-permissions">
                <ShieldCheck size={14} aria-hidden="true" />
                {t('permissions.menuItem')}
              </DropdownMenuItem>
            )}
            {rights.canAssignRole && onAssignRole && (
              <DropdownMenuItem onClick={opensSurface(onAssignRole)} data-guide-id="member-assign-role">
                <BadgeCheck size={14} aria-hidden="true" />
                {tOrgAdmin('customRoles.assign.menuItem')}
              </DropdownMenuItem>
            )}
            {rights.isAbove && lifecycleItems && (
              <>
                <DropdownMenuSeparator />
                {lifecycleItems}
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
};

export default MemberDirectoryRow;
