// Suppression d'une habitude : confirmation, puis toast « Annuler ». Un seul
// chemin pour la carte, le tableau et la liste du téléphone.
import { useState } from 'react';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { useDeleteHabit, useRestoreHabit, type Habit } from '@/modules/habits';
import { showUndoToast } from '@/lib/undo-toast';
import { useT } from '@/i18n/useT';

export function useHabitDeletion(habit: Habit) {
  const { t } = useT('habits');
  const { t: tCommon } = useT('common');
  const [asking, setAsking] = useState(false);
  const remove = useDeleteHabit();
  // « Annuler » rend l'habitude sous SON identifiant, avec son historique (R-08).
  const restore = useRestoreHabit();

  const confirm = () => {
    setAsking(false);
    // `mutateAsync` et non le `onSuccess` de `mutate` : l'habitude quitte la
    // liste aussitôt, et React Query n'appelle plus celui d'un composant démonté.
    remove.mutateAsync(habit.id).then(
      () => showUndoToast(t('card.deleted'), () => restore.mutate(habit)),
      () => undefined, // `useDeleteHabit` a déjà affiché l'erreur.
    );
  };

  const dialog = (
    <AlertDialog open={asking} onOpenChange={setAsking}>
      <AlertDialogContent className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-primary))]">
        <AlertDialogHeader>
          <AlertDialogTitle>{t('card.deleteTitle')}</AlertDialogTitle>
          <AlertDialogDescription className="text-sm text-[rgb(var(--color-text-secondary))]">
            {t('card.deleteBody', { name: habit.name })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className="min-h-11 sm:min-h-9">{tCommon('actions.cancel')}</AlertDialogCancel>
          <Button variant="destructive" className="min-h-11 bg-red-600 text-white hover:bg-red-700 sm:min-h-9" onClick={confirm}>
            {tCommon('actions.delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  return { askDelete: () => setAsking(true), dialog };
}
