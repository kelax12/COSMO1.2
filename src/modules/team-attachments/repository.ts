// TEAM-ATTACHMENTS : interface commune démo / production (mig. 285).
// Que des méthodes asynchrones : les deux côtés arrivent par `import()`.
import type { AddLinkInput, LinkParent, TeamLink } from './types';

export interface ITeamLinksRepository {
  /** Du plus ancien au plus récent. `null` : la mig. 285 n'est pas en base, le bloc se masque. */
  getLinks(parent: LinkParent): Promise<TeamLink[] | null>;
  /** Ceux que la personne a ajoutés et voit encore : export de portabilité. */
  getMyLinks(): Promise<TeamLink[]>;
  /** Lève `attachment_limit` au-delà de `MAX_LINKS`. */
  addLink(input: AddLinkInput): Promise<TeamLink>;
  /** Lève `not_found` (déjà parti) ou `not_allowed`, jamais un faux succès. */
  removeLink(id: string): Promise<void>;
}
