import { useState } from 'react';
import { Eye } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useOrgTeams } from '@/modules/org-teams';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';
import type { VisibilityReason } from './visibility.helpers';
import { useVisibility, type VisibilityTarget } from './useVisibility';

interface VisibilityPillProps extends VisibilityTarget {
  /** `icon` : l'œil seul (carte d'objectif) ; `lg` : en-tête de la page projet. */
  size?: 'sm' | 'md' | 'lg' | 'icon';
}

const SHOWN = 40;

const FOCUS = 'hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';
const PILL = `inline-flex items-center max-w-full font-medium rounded-full border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] ${FOCUS}`;
const SIZE = {
  icon: { trigger: `w-8 h-8 max-md:w-11 max-md:h-11 shrink-0 rounded-lg inline-flex items-center justify-center text-[rgb(var(--color-text-muted))] ${FOCUS}`, eye: 15, label: '' },
  sm: { trigger: `${PILL} gap-1 text-caption px-2 py-0.5`, eye: 11, label: 'max-w-[260px]' },
  md: { trigger: `${PILL} gap-1.5 text-xs px-2.5 py-1`, eye: 13, label: 'max-w-[260px]' },
  lg: { trigger: `${PILL} gap-1.5 text-sm px-3 py-1`, eye: 14, label: 'max-w-[420px]' },
} as const;

/**
 * « Visible : équipe Produit + hiérarchie · 14 personnes » (audit,
 * M12), sur un projet ou un objectif EXISTANT. Un clic dit qui, et pourquoi.
 */
const VisibilityPill = ({ orgId, teamIds: ownTeamIds, projectId, closed = false, namedIds = [], size = 'sm' }: VisibilityPillProps) => {
  const { t, tp } = useT('portfolio');
  const { data: teams = [] } = useOrgTeams(orgId);
  const [query, setQuery] = useState('');
  const { vis, teamIds, directIds, people: allPeople } = useVisibility({ orgId, teamIds: ownTeamIds, projectId, closed, namedIds });
  const names = teamIds.map((id) => teams.find((x) => x.id === id)?.name).filter(Boolean).join(', ');
  const scope = vis.wholeOrg
    ? t('visibility.wholeOrg')
    : namedIds.length > 0
      // OKR « Personnaliser » (mig. 205) : personnes nommées, avec ou sans équipes.
      ? names ? t('visibility.teamsPeopleHierarchy', { teams: names }) : t('visibility.peopleHierarchy')
      : directIds.length > 0
        ? t('visibility.teamsHierarchyMembers', { teams: names })
        : names ? t('visibility.teamsHierarchy', { teams: names }) : t('visibility.adminsOnly');
  const count = vis.viewers.size;

  const reasonLabel: Record<VisibilityReason, string> = {
    team: t('visibility.reasonTeam'),
    direct: t('visibility.reasonDirect'),
    hierarchy: t('visibility.reasonHierarchy'),
    admin: t('visibility.reasonAdmin'),
    org: t('visibility.reasonOrg'),
  };
  const q = query.trim().toLowerCase();
  const people = allPeople.filter((m) => !q || m.displayName.toLowerCase().includes(q));

  return (
    <Popover>
      <PopoverTrigger
        aria-label={t('visibility.aria', { scope, count })}
        title={size === 'icon' ? t('visibility.pill', { scope }) : undefined}
        className={SIZE[size].trigger}
      >
        <Eye size={SIZE[size].eye} aria-hidden="true" />
        {size !== 'icon' && (
          <>
            <span className={`truncate min-w-0 ${SIZE[size].label}`}>{t('visibility.pill', { scope })}</span>
            <span className="tabular-nums whitespace-nowrap shrink-0">· {tp('visibility.people', count)}</span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-0">
        <div className="p-3 border-b border-[rgb(var(--color-border))] space-y-1">
          <p className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{tp('visibility.title', count)}</p>
          <p className="text-xs text-[rgb(var(--color-text-muted))]">{vis.wholeOrg ? t('visibility.ruleOrg') : t('visibility.ruleTeams')}</p>
        </div>
        {count > 8 && (
          <div className="p-2 border-b border-[rgb(var(--color-border))]">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('visibility.search')}
              aria-label={t('visibility.search')}
              className="w-full h-8 px-2 rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-sm"
            />
          </div>
        )}
        <ul className="max-h-64 overflow-y-auto py-1">
          {people.slice(0, SHOWN).map((m) => (
            <li key={m.userId} className="flex items-center gap-2 px-3 py-1.5">
              <MemberAvatar avatar={m.avatar} name={m.displayName} size={20} />
              <span className="flex-1 min-w-0 truncate text-sm text-[rgb(var(--color-text-primary))]">{m.displayName}</span>
              <span className="text-caption text-[rgb(var(--color-text-muted))] shrink-0">{reasonLabel[vis.viewers.get(m.userId)!]}</span>
            </li>
          ))}
          {people.length > SHOWN && (
            <li className="px-3 py-1.5 text-caption text-[rgb(var(--color-text-muted))]">{tp('visibility.more', people.length - SHOWN)}</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

export default VisibilityPill;
