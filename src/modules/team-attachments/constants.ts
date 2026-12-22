// TEAM-ATTACHMENTS : clés React Query, clés de stockage et bornes (miroir de la mig. 285).
import type { LinkParent } from './types';

export const teamLinkKeys = {
  all: ['team-links'] as const,
  mine: () => [...teamLinkKeys.all, 'mine'] as const,
  list: (parent: LinkParent) => [...teamLinkKeys.all, parent.kind, parent.id] as const,
};

/** Préfixe `cosmo_` : balayées par `clearDemoStorage` à chaque nouvelle démo. */
export const TEAM_LINKS_STORAGE_KEY = 'cosmo_team_attachments';
export const LINK_REMOVALS_STORAGE_KEY = 'cosmo_team_link_removals';

export const MAX_LINKS = 20;
export const MAX_URL_LENGTH = 2000;
export const MAX_TITLE_LENGTH = 160;
/** Temps laissé pour « Annuler ». */
export const UNDO_MS = 8000;
