// Les réglages d'un objectif d'équipe, en lignes comme sur la fiche de tâche.
import { Users } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { OrgTeam } from '@/modules/org-teams';
import type { TeamOKRAudience } from '@/modules/team-okrs';
import { categoryPath, formatPath, useTeamCategories } from '@/modules/team-categories';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { CascadeFlyout, CascadeLevel } from '@/components/category/CascadeFlyout';
import { formatDate } from '@/i18n/format';
import { deadlineLocalDate } from '@/lib/deadline';
import { useT } from '@/i18n/useT';
import MemberPickList from './MemberPickList';
import TaskProperty, { TaskChoices } from './TaskProperty';
import TeamCategoryTreeSelect from './TeamCategoryTreeSelect';
import TeamPickList from './TeamPickList';

interface TeamOKRPropertiesProps {
  orgId: string;
  members: OrgMember[];
  teams: OrgTeam[];
  currentUserId?: string;
  open: string | null;
  setOpen: (v: string | null) => void;
  endDate: string;
  onEndDate: (v: string) => void;
  categoryId: string | null;
  onCategory: (v: string | null) => void;
  visMode: TeamOKRAudience;
  onVisMode: (v: TeamOKRAudience) => void;
  memberIds: string[];
  onMembers: (v: string[]) => void;
  teamIds: string[];
  onTeams: (v: string[]) => void;
}

const TeamOKRProperties = ({
  orgId, members, teams, currentUserId, open, setOpen, endDate, onEndDate, categoryId, onCategory,
  visMode, onVisMode, memberIds, onMembers, teamIds, onTeams,
}: TeamOKRPropertiesProps) => {
  const { t } = useT('org');
  const { t: ta } = useT('orgAdmin');
  const { data: categories = [] } = useTeamCategories(orgId);
  const row = (id: string) => ({ open: open === id, onToggle: () => setOpen(open === id ? null : id) });
  const empty = <span className="font-normal text-[rgb(var(--color-text-muted))]">{t('invite.choose')}</span>;
  const date = endDate ? deadlineLocalDate(endDate) : null;
  const audience = (mode: TeamOKRAudience) => ta(mode === 'org' ? 'okrModal.wholeOrg' : 'okrModal.customOption');
  const chosen = [
    ...teams.filter((team) => teamIds.includes(team.id)).map((team) => team.name),
    ...members.filter((m) => memberIds.includes(m.userId)).map((m) => m.displayName),
  ].join(', ');

  return (
    <div className="md:space-y-2">
      <TaskProperty {...row('deadline')} popup label={ta('okrModal.deadline')} value={date ? formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) : empty}>
        {(close) => (
          <div className="[&_[data-slot=calendar]]:bg-transparent max-md:[&_[data-slot=calendar]]:[--cell-size:2.75rem]">
            <DateCalendarPanel value={endDate} onSelect={(day) => { onEndDate(day); close(); }} />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('category')} label={ta('okrModal.category')} value={categoryId ? formatPath(categoryPath(categoryId, categories)) : empty}>
        {(close) => (
          <div className="max-h-80 overflow-y-auto p-1">
            <TeamCategoryTreeSelect orgId={orgId} value={categoryId} onChange={(id) => { onCategory(id); close(); }} inline />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('audience')} guideId="okr-form-audience" label={ta('okrModal.visibility')} value={audience(visMode)}>
        {(close) => (
          <TaskChoices
            label={ta('okrModal.visibility')}
            choices={(['org', 'custom'] as const).map((mode) => ({ value: mode, label: audience(mode) }))}
            current={visMode}
            onPick={(mode) => { onVisMode(mode); close(); }}
          />
        )}
      </TaskProperty>

      {/* Une seule liste, les personnes ; les équipes s'ajoutent en tête. */}
      {visMode === 'custom' && (
        <TaskProperty {...row('people')} label={ta('okrModal.customPeople')} value={chosen || empty}>
          {() => (
            <div className="max-h-72 overflow-y-auto">
              <MemberPickList
                members={members}
                value={memberIds}
                onChange={onMembers}
                currentUserId={currentUserId}
                label={ta('okrModal.customPeople')}
                alwaysSearchable
                afterSearch={teams.length > 0 ? (
                  <CascadeLevel>
                    <div className="px-1 py-1 border-b border-[rgb(var(--color-border))]">
                      <CascadeFlyout
                        id="okr-custom-teams"
                        ariaLabel={ta('okrModal.addTeam')}
                        row={(
                          <button type="button" className="flex w-full items-center gap-2.5 min-h-11 px-2 text-left text-sm font-medium text-[rgb(var(--color-accent))]">
                            <Users size={15} aria-hidden="true" />
                            {ta('okrModal.addTeam')}
                            {teamIds.length > 0 && (
                              <span className="rounded-full bg-[rgb(var(--color-accent)/0.1)] px-1.5 text-xs tabular-nums">{teamIds.length}</span>
                            )}
                          </button>
                        )}
                      >
                        <TeamPickList teams={teams} value={teamIds} onChange={onTeams} label={ta('okrModal.teamsOption')} />
                      </CascadeFlyout>
                    </div>
                  </CascadeLevel>
                ) : undefined}
              />
            </div>
          )}
        </TaskProperty>
      )}
    </div>
  );
};

export default TeamOKRProperties;
