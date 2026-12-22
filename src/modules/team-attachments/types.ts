// TEAM-ATTACHMENTS : types (mig. 285). Des liens seulement ; les fichiers sont une étape à part.

/** L'élément qui porte les liens. */
export interface LinkParent {
  kind: 'task' | 'project';
  id: string;
}

export interface TeamLink {
  id: string;
  orgId: string;
  taskId: string | null;
  projectId: string | null;
  /** `null` : compte supprimé. */
  authorId: string | null;
  /** `null` : l'écran affiche le nom du site. */
  title: string | null;
  url: string;
  createdAt: string;
}

export interface AddLinkInput {
  orgId: string;
  parent: LinkParent;
  /** Adresse déjà passée par `normalizeUrl`. */
  url: string;
  title: string | null;
}
