import { useUpdateOkr } from '@/modules/okrs';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

/** Archive ou désarchive un objectif ; un archivage se rattrape par « Annuler ». */
export function useArchiveOkr() {
  const { t } = useT('okr');
  const { mutate, mutateAsync } = useUpdateOkr();
  return async (id: string, archived: boolean) => {
    // Pas de rappel `onSuccess` sur `mutate` : la ligne archivée se démonte, il ne partirait pas.
    const ok = await mutateAsync({ id, updates: { completed: archived } }).then(() => true, () => false);
    if (ok && archived) showUndoToast(t('archive.done'), () => mutate({ id, updates: { completed: false } }));
  };
}
