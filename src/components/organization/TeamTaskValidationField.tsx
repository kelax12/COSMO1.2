import { useId } from 'react';
import { isMemberActive, type OrgMember } from '@/modules/organizations';
import type { TeamTask } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import MemberPickList from './MemberPickList';
import TaskProperty from './TaskProperty';
import type { TaskPropertyDisclosure } from './TeamTaskProperties';

interface Props {
  members: OrgMember[];
  /** Tâche existante, absente à la création. */
  task?: TeamTask | null;
  /** Moi : validateur proposé quand on coche la case. */
  me?: string;
  /** null = aucune validation (défaut) : cochée, la tâche est terminée. */
  value: string | null;
  onChange: (validatorId: string | null) => void;
  disclosure: TaskPropertyDisclosure;
  readOnly: boolean;
}

/**
 * « Nécessite une validation » : décochée par défaut. Cochée, on choisit qui
 * validera ; terminée par quelqu'un d'autre, la tâche lui revient « à valider »
 * au lieu d'être close.
 */
const TeamTaskValidationField = ({ members: all, task, me, value, onChange, disclosure, readOnly }: Props) => {
  const { t } = useT('org');
  // Le serveur refuse un validateur hors des membres actifs (mig. 233).
  const members = all.filter((m) => isMemberActive(m));
  // Sur une tâche existante, seuls le créateur, le validateur et un admin le changent.
  const locked = !!task && !!me && me !== task.createdBy && me !== task.validatorId
    && all.find((m) => m.userId === me)?.role !== 'admin';
  const disabled = readOnly || locked;
  const checkId = useId();

  return (
    <div>
      <label htmlFor={checkId} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-semibold text-[rgb(var(--color-text-primary))]">
        <input
          id={checkId}
          type="checkbox"
          className="h-4 w-4 accent-[rgb(var(--color-accent-solid))]"
          checked={value !== null}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked ? (me ?? members[0]?.userId ?? null) : null)}
        />
        {t('taskModal.validation.required')}
      </label>
      {value !== null && (
        <>
          <TaskProperty
            label={t('taskModal.validation.validator')}
            value={all.find((m) => m.userId === value)?.displayName ?? t('comments.formerMember')}
            open={disclosure.open === 'validator'}
            onToggle={() => disclosure.toggle('validator')}
            readOnly={disabled}
          >
            {(close) => (
              <div className="max-h-72 overflow-y-auto">
                <MemberPickList
                  members={members}
                  value={[value]}
                  // Une seule personne : la dernière cochée ; décocher la courante ne change rien.
                  onChange={(ids) => { onChange(ids.find((id) => id !== value) ?? value); close(); }}
                  label={t('taskModal.validation.validator')}
                />
              </div>
            )}
          </TaskProperty>
          <p className="mt-1 text-xs text-[rgb(var(--color-text-muted))]">{t('taskModal.validation.hint')}</p>
        </>
      )}
    </div>
  );
};

export default TeamTaskValidationField;
