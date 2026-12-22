// Lectures sans traduction : l'export des données perso les importe d'ici.
import { useQuery } from '@tanstack/react-query';
import { teamLinkKeys } from './constants';
import { getTeamLinksRepository } from './repository.instance';
import type { LinkParent } from './types';

/** Liens d'un élément. `data === null` : fonctionnalité pas encore en base. */
export const useTeamLinks = (parent: LinkParent) =>
  useQuery({
    queryKey: teamLinkKeys.list(parent),
    queryFn: () => getTeamLinksRepository().getLinks(parent),
    staleTime: 1000 * 60,
    refetchOnWindowFocus: true,
  });

/** Mes liens, pour l'export de mes données. */
export const useMyTeamLinks = () =>
  useQuery({
    queryKey: teamLinkKeys.mine(),
    queryFn: () => getTeamLinksRepository().getMyLinks(),
    staleTime: 1000 * 60 * 5,
  });
