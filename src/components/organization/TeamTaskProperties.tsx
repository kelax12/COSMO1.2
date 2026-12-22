// Les propriétés d'une tâche d'équipe : projet (en tête), puis statut,
// responsable, échéance, priorité et catégorie (à droite, ou en lignes sur
// téléphone).
//
// FRONTIÈRE : rien ici n'enregistre. Chaque choix modifie le brouillon de la
// fiche ; `TeamTaskModal` écrit au clic sur « Sauvegarder ».
import { Suspense } from 'react';
import { Plus } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject, TeamTaskStatus } from '@/modules/team-projects';
import { categoryPath, formatPath, useTeamCategories } from '@/modules/team-categories';
import { DateCalendarPanel } from '@/components/ui/date-picker';
import { formatDate, getIntlTag } from '@/i18n/format';
import { deadlineLocalDate, daysUntilDeadline } from '@/lib/deadline';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { useT } from '@/i18n/useT';
import MemberAvatar from './MemberAvatar';
import MemberPickList from './MemberPickList';
import TaskProperty, { TaskChoices } from './TaskProperty';
import { useOrgCreate } from './org-create.context';
import { PRIORITY_META, STATUS_META, STATUS_ORDER, priorityLabelOf, projectColor } from './team-projects.helpers';
import type { TeamTaskFormValues } from './team-task-form.helpers';

// Arbre de catégories : 21 ko bruts, chargés au premier dépliage.
const TeamCategoryTreeSelect = lazyWithRetry(() => import('./TeamCategoryTreeSelect'));

/** La propriété dépliée : une seule à la fois. */
export interface TaskPropertyDisclosure {
  open: string | null;
  toggle: (id: string) => void;
}

/** « Choisir » quand on peut remplir, « aucun » en lecture seule. */
const Empty = ({ readOnly }: { readOnly: boolean }) => {
  const { t } = useT('org');
  return <span className="font-normal text-[rgb(var(--color-text-muted))]">{readOnly ? t('popups.history.none') : t('invite.choose')}</span>;
};

export const TeamTaskProjectProperty = ({ projects, projectId, onChange, onProjectCreated, disclosure, readOnly }: {
  projects: TeamProject[];
  projectId: string;
  onChange: (projectId: string) => void;
  /** Absent = pas le droit de créer un projet. */
  onProjectCreated?: (projectId: string) => void;
  disclosure: TaskPropertyDisclosure;
  readOnly: boolean;
}) => {
  const { t } = useT('org');
  const create = useOrgCreate();
  const project = projects.find((p) => p.id === projectId);
  return (
    <TaskProperty
      id="team-task-project"
      guideId="task-form-project"
      variant="header"
      label={t('taskModal.project')}
      value={project ? (
        <><span className={`mr-2 inline-block h-2 w-2 rounded-full ${projectColor(project.color).dot}`} aria-hidden="true" />{project.name}</>
      ) : <span className="font-semibold text-[rgb(var(--color-accent))]">{t('taskModal.chooseProject')}</span>}
      open={disclosure.open === 'project'}
      onToggle={() => disclosure.toggle('project')}
      readOnly={readOnly}
    >
      {(close) => (
        <TaskChoices
          label={t('taskModal.project')}
          choices={projects.map((p) => ({ value: p.id, label: p.name, dot: projectColor(p.color).dot }))}
          current={projectId}
          onPick={(id) => { onChange(id); close(); }}
        >
          {/* Le formulaire complet, jamais un champ « nom seul » : il créait un projet sans équipe. */}
          {onProjectCreated && (
            <button
              type="button"
              onClick={() => { close(); create.openProject({ onCreated: onProjectCreated }); }}
              className="flex w-full items-center gap-2 min-h-11 md:min-h-9 px-2.5 rounded-lg text-left text-sm font-medium text-[rgb(var(--color-accent))] hover:bg-[rgb(var(--color-hover))]"
            >
              <Plus size={14} aria-hidden="true" /> {t('taskModal.createProjectAria')}
            </button>
          )}
        </TaskChoices>
      )}
    </TaskProperty>
  );
};

const STATUS_TEXT: Partial<Record<TeamTaskStatus, string>> = {
  blocked: 'text-red-700 dark:text-red-400',
  in_progress: 'text-[rgb(var(--color-accent))]',
  done: 'text-emerald-700 dark:text-emerald-400',
};

const AssigneesValue = ({ people }: { people: OrgMember[] }) => (
  <span className="inline-flex max-w-full items-center gap-2 align-middle">
    <span className="flex shrink-0 -space-x-2">
      {people.slice(0, 3).map((m) => <MemberAvatar key={m.userId} avatar={m.avatar} name={m.displayName} size={26} />)}
    </span>
    <span className="truncate">{people[0].displayName}{people.length > 1 ? ` +${people.length - 1}` : ''}</span>
  </span>
);

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « Lun. 21 déc. hier » : le jour, puis sa distance quand elle aide à décider. */
const DeadlineValue = ({ deadline, done }: { deadline: string; done: boolean }) => {
  const date = deadlineLocalDate(deadline);
  if (!date) return null;
  const days = daysUntilDeadline(deadline);
  const year = date.getFullYear() === new Date().getFullYear() ? undefined : 'numeric';
  const near = !done && days <= 7;
  return (
    <>
      {capitalized(formatDate(date, { weekday: 'short', day: 'numeric', month: 'short', year }))}
      {near && (
        <span className={`text-label font-normal ${days < 0 ? 'text-red-700 dark:text-red-400' : 'text-[rgb(var(--color-text-muted))]'}`}>
          {' '}{new Intl.RelativeTimeFormat(getIntlTag(), { numeric: 'auto' }).format(days, 'day')}
        </span>
      )}
    </>
  );
};

/** « Critique », sans le « P1 · » que la pastille des listes porte. */
const priorityWord = (priority: number) => priorityLabelOf(priority).replace(/^P?\d\s*·\s*/, '');

interface TeamTaskPropertiesProps {
  orgId: string;
  members: OrgMember[];
  /** Membres à portée d'assignation (mig. 115), assignés existants compris. */
  assignableMembers: OrgMember[];
  form: TeamTaskFormValues;
  set: {
    status: (v: TeamTaskStatus) => void;
    assigneeIds: (v: string[]) => void;
    deadline: (v: string) => void;
    priority: (v: number) => void;
    categoryId: (v: string | null) => void;
  };
  disclosure: TaskPropertyDisclosure;
  readOnly: boolean;
}

const TeamTaskProperties = ({ orgId, members, assignableMembers, form, set, disclosure, readOnly }: TeamTaskPropertiesProps) => {
  const { t } = useT('org');
  const { data: categories = [] } = useTeamCategories(orgId);
  const category = form.categoryId ? formatPath(categoryPath(form.categoryId, categories)) : '';
  const people = members.filter((m) => form.assigneeIds.includes(m.userId));
  const statusLabel = (s: TeamTaskStatus) => t(STATUS_META[s].labelKey as Parameters<typeof t>[0]);
  const empty = <Empty readOnly={readOnly} />;
  const row = (id: string) => ({ open: disclosure.open === id, onToggle: () => disclosure.toggle(id), readOnly });

  return (
    <div className="md:space-y-2">
      <TaskProperty {...row('status')} label={t('popups.task.status')} value={<span className={STATUS_TEXT[form.status]}>{statusLabel(form.status)}</span>}>
        {(close) => (
          <TaskChoices
            label={t('popups.task.status')}
            choices={STATUS_ORDER.map((s) => ({ value: s, label: statusLabel(s), dot: STATUS_META[s].dot }))}
            current={form.status}
            onPick={(s) => { set.status(s); close(); }}
          />
        )}
      </TaskProperty>

      <TaskProperty {...row('assignees')} guideId="task-form-assignees" label={t('popups.task.assignee')} value={people.length > 0 ? <AssigneesValue people={people} /> : empty}>
        {/* Reste ouvert : on choisit souvent plusieurs personnes. */}
        {() => (
          <div className="max-h-80 overflow-y-auto">
            <MemberPickList members={assignableMembers} value={form.assigneeIds} onChange={set.assigneeIds} teamGroupsOrgId={orgId} label={t('taskModal.assignTask')} />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('deadline')} id="team-task-deadline" label={t('taskModal.deadline')} value={form.deadline ? <DeadlineValue deadline={form.deadline} done={form.status === 'done'} /> : empty}>
        {(close) => (
          // La colonne est plus étroite que le calendrier : cases réduites. Au doigt : 44 px.
          <div className="[&_[data-slot=calendar]]:bg-transparent md:[&_[data-slot=calendar]]:p-2 md:[&_[data-slot=calendar]]:[--cell-size:1.75rem] max-md:[&_[data-slot=calendar]]:[--cell-size:2.75rem] max-md:[&_[role=group]_button]:min-h-11">
            <DateCalendarPanel value={form.deadline} onSelect={(day) => { set.deadline(day); close(); }} />
          </div>
        )}
      </TaskProperty>

      <TaskProperty {...row('priority')} label={t('taskModal.priority')} value={form.priority ? priorityWord(form.priority) : empty}>
        {(close) => (
          <TaskChoices
            label={t('taskModal.priority')}
            choices={[1, 2, 3, 4, 5].map((p) => ({ value: p, label: priorityWord(p), dot: PRIORITY_META[p].dot }))}
            current={form.priority}
            onPick={(p) => { set.priority(p); close(); }}
          />
        )}
      </TaskProperty>

      <TaskProperty {...row('category')} label={t('project.category')} value={category || empty}>
        {(close) => (
          <div className="max-h-80 overflow-y-auto p-1">
            <Suspense fallback={<div className="min-h-24" />}>
              <TeamCategoryTreeSelect orgId={orgId} value={form.categoryId} onChange={(id) => { set.categoryId(id); close(); }} inline />
            </Suspense>
          </div>
        )}
      </TaskProperty>
    </div>
  );
};

export default TeamTaskProperties;
