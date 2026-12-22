// « Plus de détails », replié : durée estimée, listes, validation, dépendances
// et, en création, les étapes et le premier commentaire. Chargé au premier
// dépliage (cliquet de poids de la fiche).
import type { ReactNode } from 'react';
import type { OrgMember } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import TaskDetailRow from './TaskDetailRow';
import TeamTaskDependenciesSection from './TeamTaskDependenciesSection';
import { DraftDependenciesEditor, DraftSubtasksEditor } from './TeamTaskDraftSections';
import TeamTaskListsField from './TeamTaskListsField';
import TeamTaskValidationField from './TeamTaskValidationField';
import type { TaskPropertyDisclosure } from './TeamTaskProperties';
import type { TeamTaskFormValues } from './team-task-form.helpers';

/** Sous-tâches et dépendances d'une tâche pas encore créée. */
export interface TeamTaskDraft {
  subtasks: string[];
  blockedBy: string[];
  blocks: string[];
  /** Premier commentaire : publié avec la création. */
  comment: string;
}

const TITLE = 'text-sm font-semibold text-[rgb(var(--color-text-primary))]';

/** Un nombre de minutes, écrit comme le titre : sans cadre ni bouton. */
const EstimatedTime = ({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly: boolean }) => {
  const { t } = useT('org');
  const label = t('taskModal.estimatedTime');
  if (readOnly) return <TaskDetailRow label={label}><span className="text-sm">{value || t('popups.history.none')}</span></TaskDetailRow>;
  return (
    <TaskDetailRow label={label} htmlFor="team-task-time">
      <input
        id="team-task-time"
        type="number"
        inputMode="numeric"
        min={0}
        max={100000}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={t('taskModal.timePlaceholder')}
        className="no-input-chrome h-11 w-full bg-transparent p-0 placeholder:text-[rgb(var(--color-text-muted))] focus:outline-none text-sm font-medium text-[rgb(var(--color-text-primary))] [appearance:textfield] md:h-9 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </TaskDetailRow>
  );
};

interface TeamTaskMoreDetailsProps {
  orgId: string;
  members: OrgMember[];
  me: string | undefined;
  /** La tâche enregistrée ; absente en création, on édite alors un brouillon. */
  liveTask: TeamTask | null;
  form: TeamTaskFormValues;
  set: { estimatedTime: (v: string) => void; validatorId: (v: string | null) => void };
  listIds: string[];
  onListIdsChange: (ids: string[]) => void;
  draft: TeamTaskDraft;
  onDraftChange: (patch: Partial<TeamTaskDraft>) => void;
  canEditDependencies: boolean;
  disclosure: TaskPropertyDisclosure;
  readOnly: boolean;
  /** Création : le premier commentaire. */
  children?: ReactNode;
}

const TeamTaskMoreDetails = ({
  orgId, members, me, liveTask, form, set, listIds, onListIdsChange, draft, onDraftChange, canEditDependencies, disclosure, readOnly, children,
}: TeamTaskMoreDetailsProps) => {
  const { t } = useT('org');
  return (
    <div className="space-y-6 pt-3">
      {!liveTask && (
        <section>
          <h3 className={`${TITLE} mb-2`}>{t('taskModal.subtasksTitle')}</h3>
          <DraftSubtasksEditor value={draft.subtasks} onChange={(subtasks) => onDraftChange({ subtasks })} />
        </section>
      )}
      <TeamTaskListsField orgId={orgId} value={listIds} onChange={onListIdsChange} readOnly={readOnly} />
      <TeamTaskValidationField members={members} task={liveTask} me={me} value={form.validatorId} onChange={set.validatorId} disclosure={disclosure} readOnly={readOnly} />
      <section aria-label={t('projects.dependenciesTitle')}>
        <EstimatedTime value={form.estimatedTime} onChange={set.estimatedTime} readOnly={readOnly} />
        {liveTask
          ? <TeamTaskDependenciesSection task={liveTask} canEditDependencies={canEditDependencies} />
          : (
            <DraftDependenciesEditor
              orgId={orgId}
              projectId={form.projectId}
              value={draft.blockedBy}
              onChange={(blockedBy) => onDraftChange({ blockedBy })}
              blocks={draft.blocks}
              onBlocksChange={(blocks) => onDraftChange({ blocks })}
              canEdit={canEditDependencies}
            />
          )}
      </section>
      {children}
    </div>
  );
};

export default TeamTaskMoreDetails;
