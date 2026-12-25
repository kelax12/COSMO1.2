// Visibilité de la tâche sur le profil (mig. 270, maquette 407).
//
// Même schéma que `TaskStateFields` : enregistrée à CHAQUE choix, hors du
// formulaire de la fiche. Réservée au propriétaire : un collaborateur
// éditeur ne la change pas (trigger `visibility_owner_only`), il ne la voit
// donc pas. `null` = « Comme la catégorie ». Masquée avec la page Profil.
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import { useIsDemo } from '@/lib/app-mode.store';
import { PROFILE_ENABLED } from '@/lib/profile-flag';
import VisibilitySelect from '@/components/profile/VisibilitySelect';
import { useAuth } from '@/modules/auth/AuthContext';
import { useSetItemVisibility } from '@/modules/profile';
import { useKnownTask } from '@/modules/tasks';
import TaskDetailRow from '@/components/organization/TaskDetailRow';
import { SectionCard } from './primitives';

/**
 * `card` : enveloppé dans une `SectionCard` (fiche mobile), qui n'apparaît
 * donc pas du tout pour un non-propriétaire.
 */
const TaskVisibilityField = ({ taskId, card = false }: { taskId: string; card?: boolean }) => {
  const { t } = useT('taskModal');
  const { user } = useAuth();
  const isDemo = useIsDemo();
  const task = useKnownTask(taskId);
  const setVisibility = useSetItemVisibility();
  if (!PROFILE_ENABLED || !task) return null;
  // Démo : une tâche reçue porte `sharedBy` ; production : le propriétaire est `userId`.
  const isOwner = isDemo ? !task.sharedBy : task.userId === user?.id;
  if (!isOwner) return null;

  const select = (
      <VisibilitySelect
        value={task.visibility ?? null}
        onChange={(visibility) =>
          setVisibility.mutate(
            { kind: 'task', id: task.id, visibility },
            { onError: (e) => toast.error(normalizeApiError(e).message) },
          )
        }
        inheritLabel={t('fields.visibilityInherit')}
        ariaLabel={t('fields.visibility')}
      />
  );
  if (!card) return <TaskDetailRow label={t('fields.visibility')}>{select}</TaskDetailRow>;
  return (
    <SectionCard className="mt-4">
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-[rgb(var(--color-text-secondary))]">
          {t('fields.visibility')}
        </span>
        {select}
      </div>
    </SectionCard>
  );
};

export default TaskVisibilityField;
