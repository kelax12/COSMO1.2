// Brouillon de la revue de la semaine : les décisions prises et le compte rendu
// retouché, gardés sur l'appareil jusqu'à l'enregistrement. Une clé par
// organisation, personne et périmètre ; périmé après sept jours.
import type { AssigneeChange } from '@/modules/team-projects';
import { safeParse } from '@/lib/safe-json';
import { REVIEW_DRAFT_PREFIX as PREFIX } from '@/modules/auth/session-cache';

export interface ReviewDecision {
  taskId: string;
  name: string;
  kind: 'reassigned' | 'postponed' | 'abandoned';
  /** Réassignation : à qui. */
  person?: string;
  /** Report : nouvelle échéance. */
  day?: string;
  /** De quoi annuler. */
  /** `assignees` : l'écart qui annule une réassignation, absent d'un brouillon d'avant. */
  previous: { assigneeIds: string[]; assignees?: AssigneeChange; deadline: string };
}

export interface ReviewDraft {
  decisions: ReviewDecision[];
  /** Compte rendu retouché à la main ; null tant qu'il suit les faits. */
  text: string | null;
  savedAt: string;
}

const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const EMPTY_DRAFT: ReviewDraft = { decisions: [], text: null, savedAt: '' };

const keyOf = (orgId: string, userId: string, scope: string) => `${PREFIX}:${orgId}:${userId}:${scope}`;

const storage = (): Storage | null => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export function readDraft(orgId: string, userId: string, scope: string, now = Date.now()): ReviewDraft {
  const key = keyOf(orgId, userId, scope);
  const stored = storage()?.getItem(key);
  if (!stored) return EMPTY_DRAFT;
  const raw = safeParse<Partial<ReviewDraft>>(stored);
  if (!raw?.savedAt || !Array.isArray(raw.decisions) || now - Date.parse(raw.savedAt) > MAX_AGE_MS) {
    // Périmé ou illisible : il ne reste pas sur l'appareil.
    storage()?.removeItem(key);
    return EMPTY_DRAFT;
  }
  return { decisions: raw.decisions, text: typeof raw.text === 'string' ? raw.text : null, savedAt: raw.savedAt };
}

/** Un brouillon sans décision ni texte est effacé : rien à reprendre. */
export function writeDraft(orgId: string, userId: string, scope: string, draft: Pick<ReviewDraft, 'decisions' | 'text'>): void {
  try {
    const key = keyOf(orgId, userId, scope);
    if (draft.decisions.length === 0 && draft.text === null) storage()?.removeItem(key);
    else storage()?.setItem(key, JSON.stringify({ ...draft, savedAt: new Date().toISOString() }));
  } catch {
    // Stockage plein ou refusé : la revue reste utilisable, sans reprise.
  }
}

/** Périmètre d'une revue commencée et pas encore enregistrée, ou null. */
export function draftScope(orgId: string, userId: string): string | null {
  const store = storage();
  if (!store) return null;
  const prefix = keyOf(orgId, userId, '');
  // Clés relevées d'abord : la lecture peut en supprimer.
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i));
  for (const key of keys) {
    if (!key?.startsWith(prefix)) continue;
    const scope = key.slice(prefix.length);
    if (readDraft(orgId, userId, scope).savedAt) return scope;
  }
  return null;
}
