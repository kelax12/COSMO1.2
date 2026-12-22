// Le contenu du panneau « Filtres » de l'onglet Tâches : des choix posés à plat,
// sans menu déroulant. Déplié sous la rangée de commandes (bureau), ou dans la
// feuille du bas (mobile).

import type { ReactNode } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';
import TeamColorDot from './TeamColorDot';
import type { OrgTaskFilters } from './task-filters';

const chip = 'inline-flex items-center gap-1.5 min-h-11 md:min-h-7 px-3 md:px-2.5 rounded-full border-2 border-[rgb(var(--color-chip-outline))] aria-pressed:border-[rgb(var(--color-accent-solid))] text-sm font-medium bg-[rgb(var(--color-chip-bg))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] aria-pressed:bg-[rgb(var(--color-accent-solid))] aria-pressed:text-[rgb(var(--color-accent-solid-foreground))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]';

export const PanelSection = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="space-y-1">
    <p className="text-xs font-semibold text-[rgb(var(--color-text-muted))]">{label}</p>
    {children}
  </div>
);

interface TeamTasksFilterPanelProps {
  filters: OrgTaskFilters;
  setFilters: (patch: Partial<OrgTaskFilters>) => void;
  members: OrgMember[];
  teams: OrgTeam[];
  currentUserId?: string;
  /** Listes, raccourcis, vue, et sur mobile la recherche et le tri. */
  lists?: ReactNode;
  shortcuts: ReactNode;
  display: ReactNode;
}

const TeamTasksFilterPanel = ({ filters, setFilters, members, teams, currentUserId, lists, shortcuts, display }: TeamTasksFilterPanelProps) => {
  const { t } = useT('portfolio');
  const people = [...members].sort((a, b) => Number(b.userId === currentUserId) - Number(a.userId === currentUserId));
  return (
    <div className="flex flex-col gap-2.5">
      {lists}
      <PanelSection label={t('lot7Tasks.person')}>
        <div className="flex flex-wrap gap-1 max-md:gap-1.5 max-h-40 overflow-y-auto p-0.5">
          <button type="button" className={chip} aria-pressed={filters.assignee === null} onClick={() => setFilters({ assignee: null })}>
            {t('lot7Tasks.everyone')}
          </button>
          {people.map((m) => (
            <button key={m.userId} type="button" className={chip} aria-pressed={filters.assignee === m.userId} onClick={() => setFilters({ assignee: m.userId })}>
              <MemberAvatar avatar={m.avatar} name={m.displayName} size={18} />
              {m.userId === currentUserId ? t('lot7Tasks.you') : m.displayName}
            </button>
          ))}
        </div>
      </PanelSection>
      {teams.length > 0 && (
        <PanelSection label={t('lot7Tasks.team')}>
          <div className="flex flex-wrap gap-1 max-md:gap-1.5">
            {[{ id: '', name: t('lot7Tasks.allTeams') }, { id: 'org', name: t('lot7Tasks.noTeam') }].map((o) => (
              <button key={o.id || 'all'} type="button" className={chip} aria-pressed={filters.team === o.id} onClick={() => setFilters({ team: o.id })}>
                {o.name}
              </button>
            ))}
            {teams.map((team) => (
              <button key={team.id} type="button" className={chip} aria-pressed={filters.team === team.id} onClick={() => setFilters({ team: team.id })}>
                <TeamColorDot color={team.color} />
                {team.name}
              </button>
            ))}
          </div>
        </PanelSection>
      )}
      <PanelSection label={t('lot7Tasks.shortcuts')}>{shortcuts}</PanelSection>
      <PanelSection label={t('lot7Tasks.display')}>{display}</PanelSection>
    </div>
  );
};

export default TeamTasksFilterPanel;
