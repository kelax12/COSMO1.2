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

export const initials = (name: string): string =>
  name
    .split(/[\s.@_-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('') || '?';

const TONES = [
  'bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300',
  'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
  'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
  'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
  'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/20 dark:text-cyan-300',
];

/** Teinte stable par nom : la même personne garde la même couleur. */
export function avatarTone(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return TONES[Math.abs(h) % TONES.length];
}
