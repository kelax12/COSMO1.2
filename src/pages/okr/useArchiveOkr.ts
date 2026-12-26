import { useUpdateOkr } from '@/modules/okrs';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

/** Archive ou désarchive un objectif ; un archivage se rattrape par « Annuler ». */
export function useArchiveOkr() {
  const { t } = useT('okr');
  const { mutate } = useUpdateOkr();
  return (id: string, archived: boolean) => {
    mutate({ id, updates: { completed: archived } }, {
      onSuccess: () => {
        if (archived) showUndoToast(t('archive.done'), () => mutate({ id, updates: { completed: false } }));
      },
    });
  };
}
