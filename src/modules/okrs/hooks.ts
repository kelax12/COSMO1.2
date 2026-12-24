// ═══════════════════════════════════════════════════════════════════
// OKRS MODULE - React Query Hooks
// ═══════════════════════════════════════════════════════════════════

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from '@/lib/toast';
import { getOKRsRepository } from '@/lib/repository.factory';
import { IOKRsRepository } from './repository';
import { OKR, CreateOKRInput, UpdateOKRInput, UpdateKeyResultInput, OpenedKrValues } from './types';
import { okrsKeys } from './constants';
import { recalcProgress, sanitizeKrValue } from './progress';
import { krCompletionKeys } from '@/modules/kr-completions/constants';
import { validateAsync } from '@/lib/validation/lazy';
import { translator } from '@/i18n/useT';
import { deleteKey } from '@/lib/idempotent-writes';
import { recordDemoCreationIfDemo } from '@/lib/demo-engagement';

// ═══════════════════════════════════════════════════════════════════
// REPOSITORY - Via centralized factory (demo/production mode)
// ═══════════════════════════════════════════════════════════════════

/**
 * Factory hook to get the OKRs repository
 * Uses centralized factory for demo/production mode switching
 */
// Sélection du repository : le factory est déjà un singleton paramétré par
// `appModeStore.isDemo`, et `resetRepositories()` le vide à chaque bascule
// (AuthContext). Le `useMemo(..., [isDemo])` qui vivait ici était donc
// redondant, et son commentaire était faux : `resetRepositories()` est aussi
// appelé sur des chemins où `isDemo` NE change pas (déconnexion d'une vraie
// session), où la mémo rendait alors l'instance que le factory venait de
// jeter. Six modules (events, lists, categories, friends, team-projects,
// organizations) font déjà cet appel direct. Audit A-2, item C-06.
const useOKRsRepository = (): IOKRsRepository => getOKRsRepository();

// ═══════════════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════════════

/** Un champ numérique libre laisse saisir « -5 » ou « 1e999 ». */
const sanitizeKrUpdates = (updates: UpdateKeyResultInput): UpdateKeyResultInput =>
  updates.currentValue === undefined
    ? updates
    : { ...updates, currentValue: sanitizeKrValue(updates.currentValue) };

/**
 * Invalidate all OKR-related queries.
 * Inclut kr-completions car create/update peuvent insérer dans le journal
 * quand des KR sont créées/transitionnées en complétées.
 */
const invalidateAllOKRQueries = (queryClient: ReturnType<typeof useQueryClient>) => {
  queryClient.invalidateQueries({ queryKey: okrsKeys.lists() });
  queryClient.invalidateQueries({ queryKey: krCompletionKeys.all });
};

// ═══════════════════════════════════════════════════════════════════
// READ HOOKS
// ═══════════════════════════════════════════════════════════════════

/**
 * Fetch all OKRs
 */
export const useOkrs = (options?: { enabled?: boolean }) => {
  const repository = useOKRsRepository();
  return useQuery({
    queryKey: okrsKeys.lists(),
    queryFn: () => repository.getAll(),
    enabled: options?.enabled ?? true,
    staleTime: 1000 * 60 * 5, // 5 minutes explicite — les mutations invalident déjà le cache
  });
};

// ═══════════════════════════════════════════════════════════════════
// COMPUTED HOOKS
// ═══════════════════════════════════════════════════════════════════

// ═══════════════════════════════════════════════════════════════════
// WRITE HOOKS (Mutations)
// ═══════════════════════════════════════════════════════════════════

/**
 * Create a new OKR
 */
export const useCreateOkr = () => {
  const queryClient = useQueryClient();
  const repository = useOKRsRepository();

  return useMutation({
    mutationFn: async (input: CreateOKRInput) => {
      await validateAsync('okr.create', input);
      return repository.create(input);
    },
    onSuccess: () => {
      // Engagement démo (src/lib/demo-engagement.ts) : no-op hors démo.
      recordDemoCreationIfDemo();
      invalidateAllOKRQueries(queryClient);
    },
    onError: (error: Error) => {
      toast.error(translator('errors').t('mutation.createOkr', { message: error.message }));
    },
  });
};

// Une écriture à la fois : la base met en file deux requêtes du même objectif,
// mais pas dans l'ordre des frappes. La plus lente poserait la valeur finale.
const OKR_WRITES = { id: 'okr-writes' } as const;
const KR_PROGRESS = ['okr', 'kr-progress'] as const;

/**
 * Update an existing OKR with optimistic update
 */
export const useUpdateOkr = () => {
  const queryClient = useQueryClient();
  const repository = useOKRsRepository();

  return useMutation({
    scope: OKR_WRITES,
    mutationFn: async ({ id, updates, openedKrValues }: {
      id: string;
      updates: UpdateOKRInput;
      openedKrValues?: OpenedKrValues;
    }) => {
      await validateAsync('okr.update', updates);
      return repository.update(id, updates, openedKrValues);
    },

    // Optimistic update
    onMutate: async ({ id, updates }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: okrsKeys.lists() });

      // Snapshot current state
      const previousOKRs = queryClient.getQueryData<OKR[]>(okrsKeys.lists());

      // Optimistically update the list
      if (previousOKRs) {
        queryClient.setQueryData<OKR[]>(okrsKeys.lists(), (old) =>
          old?.map((okr) =>
            okr.id === id ? { ...okr, ...updates } : okr
          )
        );
      }

      return { previousOKRs };
    },

    // Rollback on error
    onError: (error: Error, _variables, context) => {
      if (context?.previousOKRs) {
        queryClient.setQueryData(okrsKeys.lists(), context.previousOKRs);
      }
      toast.error(translator('errors').t('mutation.updateOkr', { message: error.message }));
    },

    // Refetch on settle
    onSettled: (updatedOKR) => {
      if (updatedOKR) {
        // Update specific OKR in cache
        queryClient.setQueryData(okrsKeys.detail(updatedOKR.id), updatedOKR);
      }
      invalidateAllOKRQueries(queryClient);
    },
  });
};

/**
 * Delete an OKR with optimistic update
 */
export const useDeleteOkr = () => {
  const queryClient = useQueryClient();
  const repository = useOKRsRepository();

  return useMutation({
    mutationKey: deleteKey('okr'),
    mutationFn: (id: string) => repository.delete(id),

    // Optimistic update
    onMutate: async (id: string) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: okrsKeys.all });

      // Snapshot current state
      const previousOKRs = queryClient.getQueryData<OKR[]>(okrsKeys.lists());

      // Optimistically remove from list
      if (previousOKRs) {
        queryClient.setQueryData<OKR[]>(okrsKeys.lists(), (old) =>
          old?.filter((okr) => okr.id !== id)
        );
      }

      return { previousOKRs };
    },

        // Rollback on error (useDeleteOkr)
    onError: (error: Error, _id, context) => {
      if (context?.previousOKRs) {
        queryClient.setQueryData(okrsKeys.lists(), context.previousOKRs);
      }
      toast.error(translator('errors').t('mutation.deleteOkr', { message: error.message }));
    },

    // Cleanup on settle
    onSettled: (_result, _error, deletedId) => {
      // Remove from detail cache
      queryClient.removeQueries({ queryKey: okrsKeys.detail(deletedId) });
      invalidateAllOKRQueries(queryClient);
    },
  });
};

/**
 * Update a KeyResult within an OKR with optimistic update
 */
export const useUpdateKeyResult = () => {
  const queryClient = useQueryClient();
  const repository = useOKRsRepository();

  return useMutation({
    mutationKey: KR_PROGRESS,
    scope: OKR_WRITES,
    mutationFn: ({ okrId, keyResultId, updates }: {
      okrId: string;
      keyResultId: string;
      updates: UpdateKeyResultInput;
    }) => repository.updateKeyResult(okrId, keyResultId, sanitizeKrUpdates(updates)),
    // Note: completion record is created atomically inside the repository
    // (localStorage writes are synchronous — no race condition possible)

    // Optimistic update
    onMutate: async ({ okrId, keyResultId, updates }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: okrsKeys.all });

      // Snapshot current state
      const previousOKRs = queryClient.getQueryData<OKR[]>(okrsKeys.lists());

      // Optimistically update the key result
      const { step: _step, ...shown } = sanitizeKrUpdates(updates);
      if (previousOKRs) {
        queryClient.setQueryData<OKR[]>(okrsKeys.lists(), (old) =>
          old?.map((okr) => {
            if (okr.id === okrId) {
              const updatedKeyResults = okr.keyResults.map((kr) => {
                if (kr.id !== keyResultId) return kr;
                const merged = { ...kr, ...shown };
                // Auto-set completedAt (mirrors localStorage repo + Supabase trigger)
                if (merged.completed && !merged.completedAt) {
                  merged.completedAt = new Date().toISOString();
                }
                if (merged.completed === false) {
                  merged.completedAt = null;
                }
                return merged;
              });
              return {
                ...okr,
                keyResults: updatedKeyResults,
                progress: recalcProgress(updatedKeyResults).progress,
              };
            }
            return okr;
          })
        );
      }

      return { previousOKRs };
    },

    // Rollback on error (useUpdateKeyResult)
    onError: (error: Error, _variables, context) => {
      if (context?.previousOKRs) {
        queryClient.setQueryData(okrsKeys.lists(), context.previousOKRs);
      }
      toast.error(translator('errors').t('mutation.updateKeyResult', { message: error.message }));
    },

    // Refetch caches after mutation completes
    onSettled: (updatedOKR) => {
      if (updatedOKR) {
        queryClient.setQueryData(okrsKeys.detail(updatedOKR.id), updatedOKR);
      }
      // D'autres frappes attendent leur tour : relire maintenant ramènerait
      // l'ancienne valeur sous les doigts. La dernière relira.
      if (queryClient.isMutating({ mutationKey: KR_PROGRESS }) > 1) return;
      invalidateAllOKRQueries(queryClient);
      queryClient.invalidateQueries({ queryKey: krCompletionKeys.all });
    },
  });
};

// ═══════════════════════════════════════════════════════════════════
// RE-EXPORTS for convenience
// ═══════════════════════════════════════════════════════════════════

export type { OKR, KeyResult, CreateOKRInput, UpdateOKRInput, UpdateKeyResultInput, OKRFilters } from './types';
export { okrsKeys } from './constants';

// ═══════════════════════════════════════════════════════════════════
// RESTAURATION (« Annuler ») — recree l'objet sous SON identifiant
// ═══════════════════════════════════════════════════════════════════
//
// Separe de `useCreateOkr` a dessein : l'identifiant passe par le second
// argument de `create()`, hors du payload, donc hors de portee d'un objet de
// formulaire enrichi depuis les devtools. Contrat complet et raison de ce
// decoupage : `src/lib/restore-id.ts` (R-08).
//
// ⚠️ N'appeler QUE depuis un toast d'annulation.