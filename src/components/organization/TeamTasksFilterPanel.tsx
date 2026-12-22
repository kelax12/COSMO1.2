// Le contenu du panneau « Filtres » de l'onglet Tâches : les personnes se cherchent
// dans un champ, les autres choix sont posés à plat. Déplié sous la rangée de commandes (bureau), ou dans la
// feuille du bas (mobile).

import type { ReactNode } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import { useT } from '@/i18n/useT';
import PeopleFilterField from './PeopleFilterField';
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
  return (
    <div className="flex flex-col gap-2.5">
      {lists}
      <PanelSection label={t('lot7Tasks.person')}>
        <PeopleFilterField
          members={members}
          value={filters.assignees}
          onChange={(assignees) => setFilters({ assignees })}
          currentUserId={currentUserId}
          label={t('lot7Tasks.person')}
        />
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
