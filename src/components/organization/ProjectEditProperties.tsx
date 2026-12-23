// Les réglages d'un projet, en lignes comme sur la fiche de tâche : au repos on
// lit la valeur, un clic déplie les choix.
import type { OrgMember } from '@/modules/organizations';
import type { TeamProjectStatus } from '@/modules/team-projects';
import { categoryPath, formatPath, type TeamCategory } from '@/modules/team-categories';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { formatDate } from '@/i18n/format';
import { deadlineLocalDate } from '@/lib/deadline';
import { useT } from '@/i18n/useT';
import MemberPickList from './MemberPickList';
import TaskProperty, { TaskChoices } from './TaskProperty';
import TeamCategoryTreeSelect from './TeamCategoryTreeSelect';
import { PROJECT_STATUSES } from './portfolio.helpers';

interface ProjectEditPropertiesProps {
  orgId: string;
  members: OrgMember[];
  categories: TeamCategory[];
  canChangeOwner: boolean;
  status: TeamProjectStatus;
  onStatus: (v: TeamProjectStatus) => void;
  categoryId: string | null;
  onCategory: (v: string | null) => void;
  dueDate: string;
  onDueDate: (v: string) => void;
  ownerIds: string[];
  onOwners: (v: string[]) => void;
  memberIds: string[];
  onMembers: (v: string[]) => void;
  /** La ligne dépliée, tenue par la fenêtre : Échap la referme avant tout. */
  open: string | null;
  setOpen: (v: string | null) => void;
}

const ProjectEditProperties = ({
  orgId, members, categories, canChangeOwner, status, onStatus, categoryId, onCategory,
  dueDate, onDueDate, ownerIds, onOwners, memberIds, onMembers, open, setOpen,
}: ProjectEditPropertiesProps) => {
  const { t } = useT('org');
  const { t: pf } = useT('portfolio');
  const row = (id: string) => ({ open: open === id, onToggle: () => setOpen(open === id ? null : id) });
  const empty = <span className="font-normal text-[rgb(var(--color-text-muted))]">{t('invite.choose')}</span>;
  const names = (ids: string[]) => ids.map((id) => members.find((m) => m.userId === id)?.displayName).filter(Boolean).join(', ');
  const category = categoryId ? formatPath(categoryPath(categoryId, categories)) : '';
  const date = dueDate ? deadlineLocalDate(dueDate) : null;

  return (
    <div className="md:space-y-2">
      <TaskProperty {...row('status')} label={pf('edit.status')} value={pf(`status.${status}`)}>
        {(close) => (
          <TaskChoices
            label={pf('edit.status')}
            choices={PROJECT_STATUSES.map((s) => ({ value: s, label: pf(`status.${s}`) }))}
            current={status}
            onPick={(s) => { onStatus(s); close(); }}
          />
        )}
      </TaskProperty>

      <TaskProperty {...row('due')} popup guideId="project-form-due" label={pf('edit.dueDate')} value={date ? formatDate(date, { day: 'numeric', month: 'short', year: 'numeric' }) : empty}>
        {(close) => (
          <div className="[&_[data-slot=calendar]]:bg-transparent max-md:[&_[data-slot=calendar]]:[--cell-size:2.75rem]">
            <DateCalendarPanel value={dueDate} onSelect={(day) => { onDueDate(day); close(); }} />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('category')} label={t('project.category')} value={category || empty}>
        {(close) => (
          <div className="max-h-80 overflow-y-auto p-1">
            <TeamCategoryTreeSelect orgId={orgId} value={categoryId} onChange={(id) => { onCategory(id); close(); }} inline />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('owners')} readOnly={!canChangeOwner} label={pf('new.owners')} value={names(ownerIds) || pf('noOwner')}>
        {() => (
          <div className="max-h-80 overflow-y-auto">
            <MemberPickList members={members} value={ownerIds} onChange={onOwners} label={pf('new.owners')} />
          </div>
        )}
      </TaskProperty>

      {canChangeOwner && (
        <TaskProperty {...row('members')} label={pf('new.members')} value={names(memberIds) || empty}>
          {() => (
            <div className="max-h-80 overflow-y-auto">
              <MemberPickList members={members.filter((m) => !ownerIds.includes(m.userId))} value={memberIds} onChange={onMembers} label={pf('new.members')} />
            </div>
          )}
        </TaskProperty>
      )}
    </div>
  );
};

export default ProjectEditProperties;
