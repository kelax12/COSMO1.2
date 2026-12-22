// TEAM-ATTACHMENTS : écritures. Les messages vivent dans le composant.
import { useEffect, useSyncExternalStore } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { teamLinkKeys } from './constants';
import { getTeamLinksRepository } from './repository.instance';
import {
  flushRemovals, removalStates, replayRemovals, scheduleRemoval, subscribeToRemovals, undoRemoval,
} from './removal-queue';
import type { LinkParent, TeamLink } from './types';

/** Efface un lien. Déjà parti (retiré ailleurs) : c'est ce qu'on voulait. */
const removeOnce = async (id: string): Promise<void> => {
  try {
    await getTeamLinksRepository().removeLink(id);
  } catch (error) {
    if ((error as { code?: string }).code !== 'not_found') throw error;
  }
};

export function useAddTeamLink(orgId: string, parent: LinkParent) {
  const queryClient = useQueryClient();
  const queryKey = teamLinkKeys.list(parent);
  return useMutation({
    mutationFn: async (input: { url: string; title: string | null }) => {
      // Un retrait encore annulable occupe une place en base : il part d'abord.
      const links = queryClient.getQueryData<TeamLink[] | null>(queryKey) ?? [];
      await flushRemovals(links.map((l) => l.id));
      return getTeamLinksRepository().addLink({ orgId, parent, ...input });
    },
    // L'écran dit l'échec et garde la saisie : la personne réessaie elle-même.
    // Une reprise automatique pourrait ajouter le lien deux fois.
    retry: false,
    // Hors ligne, échouer tout de suite au lieu d’attendre en silence.
    networkMode: 'always',
    onSuccess: (link) => {
      queryClient.setQueryData<TeamLink[] | null>(queryKey, (old) => [...(old ?? []), link]);
      void queryClient.invalidateQueries({ queryKey: teamLinkKeys.mine() });
    },
    onError: () => { void queryClient.invalidateQueries({ queryKey }); },
  });
}

/** Retraits annulables d'un élément. Ce qui attend part quand le bloc se démonte. */
export function useLinkRemovals(parent: LinkParent, userId: string | undefined, onError: () => void) {
  const queryClient = useQueryClient();
  const { kind, id: parentId } = parent;
  const states = useSyncExternalStore(subscribeToRemovals, removalStates);

  useEffect(() => {
    const queryKey = teamLinkKeys.list({ kind, id: parentId });
    if (userId) {
      void replayRemovals(userId, removeOnce).then((done) => {
        if (done) void queryClient.invalidateQueries({ queryKey: teamLinkKeys.all });
      });
    }
    return () => {
      const links = queryClient.getQueryData<TeamLink[] | null>(queryKey) ?? [];
      void flushRemovals(links.map((l) => l.id));
    };
  }, [kind, parentId, userId, queryClient]);

  const remove = (link: TeamLink) => {
    if (!userId) return;
    const queryKey = teamLinkKeys.list(parent);
    scheduleRemoval({
      id: link.id,
      userId,
      send: async () => {
        await removeOnce(link.id);
        // Une relecture partie avant l'effacement rapporterait encore le lien.
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData<TeamLink[] | null>(queryKey, (old) => old?.filter((l) => l.id !== link.id) ?? old);
        void queryClient.invalidateQueries({ queryKey: teamLinkKeys.mine() });
      },
      onError,
    });
  };

  return { states, remove, undo: undoRemoval };
}
