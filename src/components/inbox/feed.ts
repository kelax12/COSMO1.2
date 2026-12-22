// ═══════════════════════════════════════════════════════════════════
// Le flux de la boîte de réception : un seul modèle de ligne pour tout ce
// qui attend une réponse (demande d'ami, tâche ou liste partagée, invitation
// et demande d'adhésion d'entreprise, retrait, mention).
//
// `InboxMenu` traduit chaque source en `InboxFeedItem` ; `InboxFeed` ne
// connaît que ce modèle. Les mutations restent chez `InboxMenu` (seul à
// savoir ce qu'une réponse invalide), cachées derrière `respond`.
// ═══════════════════════════════════════════════════════════════════

export type InboxTab = 'all' | 'friends' | 'shares' | 'org';
export type InboxSource = Exclude<InboxTab, 'all'>;

export interface InboxAction {
  label: string;
  /** Nom accessible : nomme la chose (« Accepter la demande d'ami de Lucas »). */
  aria: string;
}

export interface InboxFeedItem {
  key: string;
  source: InboxSource;
  /** Date ISO d'arrivée : sert au tri, à « Nouveau » et à la durée relative. */
  at?: string | null;
  actor: string;
  /** Photo de profil (image, emoji) ; absente : initiales. */
  avatar?: string;
  /** Auteur inconnu d'ici : une arobase plutôt que des initiales inventées. */
  anonymous?: boolean;
  /** Mène à l'endroit concerné (mention) : toute la ligne devient cliquable. */
  open?: () => void;
  /** Suite de la phrase après le nom (« veut vous ajouter en ami »). */
  verb: string;
  /** Objet concerné (titre de tâche, de liste). */
  object?: string;
  objectKind?: 'task' | 'list';
  /** Ligne secondaire (e-mail, nombre de tâches). */
  meta?: string;
  /** Pastille d'espace d'une mention. */
  badge?: string;
  /** Aperçu d'une tâche partagée, déplié au clic. */
  detail?: { deadline?: string; category?: string; priority?: number; description?: string };
  /** Absent : rien à répondre ici (mention sans tâche liée). */
  primary?: InboxAction;
  /** Absent : la ligne n'a qu'une action (prendre acte). */
  secondary?: InboxAction;
  /** Message du toast d'annulation. */
  doneMessage: (accept: boolean) => string;
  /** Exécute la réponse (appelé après le délai d'annulation). */
  respond: (accept: boolean) => void;
  testId?: string;
}

export const UNDO_MS = 5000;

/** Plus récent d'abord ; un élément sans date passe après les datés. */
export const sortFeed = (items: InboxFeedItem[]): InboxFeedItem[] =>
  [...items].sort((a, b) => (b.at ? Date.parse(b.at) : 0) - (a.at ? Date.parse(a.at) : 0));

/** Jamais ouverte (`seenAt` nul) : tout est nouveau. */
export const isFresh = (item: InboxFeedItem, seenAt: number | null): boolean =>
  seenAt === null || (!!item.at && Date.parse(item.at) > seenAt);

const seenKey = (userId?: string) => `cosmo_inbox_seen_at:${userId ?? 'anon'}`;

export function readSeenAt(userId?: string): number | null {
  try {
    const raw = localStorage.getItem(seenKey(userId));
    const n = raw === null ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function writeSeenAt(userId: string | undefined, at: number): void {
  try {
    localStorage.setItem(seenKey(userId), String(at));
  } catch {
    /* stockage plein ou interdit : « Nouveau » reviendra, rien de plus */
  }
}
