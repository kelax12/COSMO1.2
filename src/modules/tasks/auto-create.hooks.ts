// Création d'une tâche sous un identifiant tiré d'avance par l'application
// (tâche du jour d'une habitude), jamais par un formulaire (`src/lib/restore-id.ts`).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getTasksRepository } from '@/lib/repository.factory';
import { validateAsync } from '@/lib/validation/lazy';
import { translator } from '@/i18n/useT';
import { toast } from '@/lib/toast';
import { taskKeys } from './constants';
import type { CreateTaskInput, Task } from './types';

interface AutoCreate {
  id: string;
  input: CreateTaskInput;
  /** Reprise : la tentative précédente a pu écrire la tâche sans que la réponse arrive. */
  retry?: boolean;
}

export const useCreateTaskOnce = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input, retry }: AutoCreate): Promise<Task> => {
      await validateAsync('task.create', input);
      const repository = getTasksRepository();
      const written = retry ? await repository.getById(id) : null;
      return written ?? repository.create(input, { restoreId: id });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.all }),
    onError: (error: Error) => {
      toast.error(translator('errors').t('mutation.createTask', { message: error.message }));
    },
  });
};
