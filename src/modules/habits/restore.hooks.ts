// ═══════════════════════════════════════════════════════════════════
// HABITS — restauration d'une habitude supprimee (« Annuler »)
// ═══════════════════════════════════════════════════════════════════
//
// Jumeau de `src/modules/tasks/restore.hooks.ts`, ajoute par C-37.
//
// `HabitCard` recreait l'habitude avec `const { id: _id, ...rest }`, donc sous
// un NOUVEL identifiant. Tout ce qui est keye par l'identifiant d'habitude
// restait alors orphelin, en silence — au premier rang la pause
// (`use-habit-pauses`, clef `cosmo_habit_pauses`, indexee par `habit.id`) et
// l'historique de complétions cote Supabase.
//
// Contrat complet et raison du second argument : `src/lib/restore-id.ts` (R-08).
//
// ⚠️ N'appeler QUE depuis un toast d'annulation.

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getHabitsRepository } from '@/lib/repository.factory';
import { splitRestore } from '@/lib/restore-id';
import { habitKeys } from './constants';
import { readDeletedHabit, restoreAutoTask } from './deleted-snapshot';
import type { CreateHabitInput, Habit } from './types';
import { toast } from '@/lib/toast';
// Sentry n'est PLUS importe statiquement : il est charge apres le premier
// rendu (arbitrage C-13/C-14). `monitoring` est la seule porte, et elle
// tamponne ce qui arrive avant le chargement.
import * as monitoring from '@/lib/monitoring';
import { translator } from '@/i18n/useT';

const reportFailure = (error: Error): void => {
  toast.error(translator('errors').t('mutation.restoreHabit', { message: error.message }));
  monitoring.captureException(error, {
    level: 'error',
    tags: { context: 'restore-undo', restore_entity: 'habit' },
  });
};

export const useRestoreHabit = () => {
  const queryClient = useQueryClient();
  const repository = getHabitsRepository();

  return useMutation({
    mutationFn: async (snapshot: Habit) => {
      const deleted = readDeletedHabit(queryClient, snapshot.id);
      const { payload, options } = splitRestore({
        ...snapshot,
        completions: deleted?.completions ?? snapshot.completions,
      });
      const restored = await repository.createHabit(payload as CreateHabitInput, options);
      // L'habitude est revenue : un échec sur l'option ne l'annonce pas perdue.
      if (deleted?.autoTask) await restoreAutoTask(deleted.autoTask).catch((error: Error) => reportFailure(error));
      return restored;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: habitKeys.all });
    },
    // Un « Annuler » rate doit se VOIR : `console.error` est supprime du bundle
    // de production (vite.config.ts), l'echec serait donc muet.
    onError: reportFailure,
  });
};
