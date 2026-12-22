// TEAM-ATTACHMENTS : règles pures. La base rejoue les mêmes (mig. 285).
import type { TeamProject, TeamProjectMember } from '@/modules/team-projects';
import { MAX_URL_LENGTH } from './constants';
import type { TeamLink } from './types';

export type UrlResult = { url: string } | { error: 'invalid' | 'tooLong' };

const INVALID: UrlResult = { error: 'invalid' };

/**
 * Adresse saisie → adresse enregistrée. Sans protocole, `https://` est ajouté :
 * il faut alors un point dans le nom du site, sinon « bonjour » en serait un.
 * Refusés : autre protocole, espace, identifiants (`moi:secret@site`).
 */
export function normalizeUrl(input: string): UrlResult {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return INVALID;
  const explicit = /^https?:\/\//i.test(raw);
  // `site.fr:8080` n'est pas un protocole : un point ou un chiffre le trahit.
  if (!explicit && /^[a-z][a-z0-9+-]*:(?!\d)/i.test(raw)) return INVALID;
  let parsed: URL;
  try {
    parsed = new URL(explicit ? raw : `https://${raw.replace(/^\/+/, '')}`);
  } catch {
    return INVALID;
  }
  const { protocol, hostname, username, password, href } = parsed;
  if (protocol !== 'https:' && protocol !== 'http:') return INVALID;
  if (!hostname || username || password || (!explicit && !hostname.includes('.'))) return INVALID;
  return href.length > MAX_URL_LENGTH ? { error: 'tooLong' } : { url: href };
}

/** Adresse à ouvrir, rejugée à l'affichage : `undefined` si elle n'est pas sûre. */
export const safeHref = (url: string): string | undefined => {
  const result = normalizeUrl(url);
  return 'url' in result ? result.url : undefined;
};

/** « docs.google.com », sans `www.`. */
export const siteOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

export interface LinkRights {
  canAdd: boolean;
  canRemove: (link: TeamLink) => boolean;
}

/**
 * Miroir des policies de la mig. 285. Projet inconnu (pas encore lu) ou
 * archivé : lecture seule. Un administrateur n'est pas bridé par le rôle
 * « lecteur », comme pour une tâche (mig. 190).
 */
export function linkRights(o: {
  userId: string | undefined;
  isAdmin: boolean;
  project: Pick<TeamProject, 'id' | 'ownerId' | 'archivedAt'> | undefined;
  projectMembers: Pick<TeamProjectMember, 'projectId' | 'userId' | 'role'>[];
}): LinkRights {
  const { userId, isAdmin, project } = o;
  if (!userId || !project || project.archivedAt) return { canAdd: false, canRemove: () => false };
  const role = o.projectMembers.find((m) => m.projectId === project.id && m.userId === userId)?.role;
  const manages = isAdmin || project.ownerId === userId || role === 'lead';
  return {
    canAdd: isAdmin || role !== 'viewer',
    canRemove: (link) => manages || link.authorId === userId,
  };
}
