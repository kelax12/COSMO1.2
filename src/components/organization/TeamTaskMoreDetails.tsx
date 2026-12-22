// « Plus de détails », replié : durée estimée, listes, validation, dépendances
// et, en création, les étapes et le premier commentaire. Chargé au premier
// dépliage (cliquet de poids de la fiche).
import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { OrgMember } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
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
}

const TITLE = 'text-sm font-semibold text-[rgb(var(--color-text-primary))]';
const STEP = 'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]';

const EstimatedTime = ({ value, onChange, readOnly }: { value: string; onChange: (v: string) => void; readOnly: boolean }) => {
  const { t } = useT('org');
  const step = (delta: number) => onChange(String(Math.max(0, (Number(value) || 0) + delta)));
  if (readOnly) {
    return <p className="text-sm text-[rgb(var(--color-text-primary))]"><span className={TITLE}>{t('taskModal.estimatedTime')}</span> {value || t('popups.history.none')}</p>;
  }
  return (
    <div>
      <label htmlFor="team-task-time" className={`${TITLE} mb-2 block`}>{t('taskModal.estimatedTime')}</label>
      <div className="flex max-w-72 gap-2">
        <input
          id="team-task-time"
          type="number"
          min={0}
          max={100000}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={t('taskModal.timePlaceholder')}
          className="h-11 min-w-0 flex-1 appearance-none bg-[rgb(var(--color-surface))] px-3 text-sm text-[rgb(var(--color-text-primary))]"
        />
        <button type="button" onClick={() => step(-5)} className={STEP} aria-label={t('taskModal.estimatedTimeDecrease')}><Minus size={18} aria-hidden="true" /></button>
        <button type="button" onClick={() => step(5)} className={STEP} aria-label={t('taskModal.estimatedTimeIncrease')}><Plus size={18} aria-hidden="true" /></button>
      </div>
    </div>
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
  /** Création : « Créer et commenter ». */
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
      <EstimatedTime value={form.estimatedTime} onChange={set.estimatedTime} readOnly={readOnly} />
      <TeamTaskListsField orgId={orgId} value={listIds} onChange={onListIdsChange} readOnly={readOnly} />
      <TeamTaskValidationField members={members} task={liveTask} me={me} value={form.validatorId} onChange={set.validatorId} disclosure={disclosure} readOnly={readOnly} />
      <section>
        <h3 className={`${TITLE} mb-2`}>{t('projects.dependenciesTitle')}</h3>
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
