// Logique pure de OKRPage — extraite pour être testable.
// Comportement déplacé verbatim depuis OKRPage.tsx.
import type { OKR, KeyResult, OpenedKrValues } from '@/modules/okrs';
import { krWeight, recalcProgress } from '@/modules/okrs';
import { daysUntilDeadline, deadlineDayKey } from '@/lib/deadline';

// Objectif enrichi (champ optionnel local). Partagé OKRPage ↔ OKRCard.
export type Objective = OKR & { estimatedTime?: number };

// Progression moyenne pondérée (%) d'un objectif à partir de ses key results.
// Chaque KR est pondéré par son coefficient krWeight (1–10, défaut 1).
// Garde anti division par zéro (targetValue > 0), cf. faille B17.
export function getProgress(keyResults: KeyResult[]): number {
  if (keyResults.length === 0) return 0;
  let weightedSum = 0;
  let totalWeight = 0;
  for (const kr of keyResults) {
    const w = krWeight(kr);
    totalWeight += w;
    if (kr.targetValue > 0) weightedSum += (kr.currentValue / kr.targetValue * 100) * w;
  }
  return totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;
}

/**
 * Un OKR marqué terminé PARCE QU'il était en retard (validé depuis le popup
 * de revue d'échéance, `useDeadlineReview`) doit redevenir un OKR « en cours »
 * dès que sa deadline est repoussée dans le futur — sinon il reste coincé
 * dans « OKR terminés » et ne réapparaît plus jamais parmi les OKR actifs
 * (Dashboard « OKR en cours », grille de la page OKR), même après correction.
 *
 * ⚠️ `OKRModalSheet` reconduit `editingObjective.completed` tel quel dans le
 * formulaire d'édition (aucune case à cocher pour le décomplété) : sans cette
 * règle, repousser la deadline ne change RIEN à ce champ.
 *
 * Ne se déclenche QUE si l'ancienne deadline était déjà dépassée — un OKR
 * complété EN AVANCE (deadline encore future au moment où il a été marqué
 * terminé) n'est pas concerné : repousser sa date de clôture ne doit pas le
 * rouvrir dans son dos.
 */
export function shouldReopenOnDeadlineExtension(
  previous: Pick<OKR, 'completed' | 'endDate'>,
  nextEndDate: string,
  now: Date = new Date(),
): boolean {
  if (!previous.completed) return false;
  const wasOverdue = new Date(previous.endDate).getTime() < now.getTime();
  const willBeFuture = new Date(nextEndDate).getTime() > now.getTime();
  return wasOverdue && willBeFuture;
}

/**
 * L'archivage se propose, il ne se fait jamais seul : tous les résultats clés
 * atteints, ou date de fin dépassée. `completed` = archivé.
 */
export const canArchive = (o: Pick<OKR, 'completed' | 'keyResults' | 'endDate'>, now: Date = new Date()): boolean =>
  !o.completed && (recalcProgress(o.keyResults).completed || daysUntilDeadline(o.endDate, undefined, now) < 0);

const krFields = (keyResults: KeyResult[]): string =>
  JSON.stringify(keyResults.map((k) => [
    k.id, k.title, k.currentValue, k.targetValue, k.unit, k.estimatedTime, krWeight(k),
  ]));

/**
 * Ce que la personne a changé depuis l'ouverture. Renvoyer tout l'objectif
 * ramènerait ses résultats clés à leur valeur d'ouverture, et retirerait du
 * journal ce qui a été avancé entre-temps dans une autre fenêtre.
 */
export function changedOkrFields(opened: Objective, form: Omit<Objective, 'id'>): Partial<Omit<Objective, 'id'>> {
  const changed: Partial<Omit<Objective, 'id'>> = {};
  if (form.title !== opened.title) changed.title = form.title;
  if (form.description !== (opened.description ?? '')) changed.description = form.description;
  if (form.category !== (opened.category ?? '')) changed.category = form.category;
  if (form.completed !== opened.completed) changed.completed = form.completed;
  if (deadlineDayKey(form.startDate) !== deadlineDayKey(opened.startDate)) changed.startDate = form.startDate;
  if (deadlineDayKey(form.endDate) !== deadlineDayKey(opened.endDate)) changed.endDate = form.endDate;
  if (krFields(form.keyResults) !== krFields(opened.keyResults)) {
    changed.keyResults = form.keyResults;
    changed.progress = form.progress;
  }
  return changed;
}

/**
 * L'écriture d'une édition : les champs changés, et les valeurs lues à
 * l'ouverture pour que la base garde ce qui a avancé depuis sans être retouché.
 */
export const okrEdit = (
  opened: Objective,
  form: Omit<Objective, 'id'>,
  forced: Partial<Pick<Objective, 'completed'>> = {},
): { id: string; updates: Partial<Omit<Objective, 'id'>>; openedKrValues: OpenedKrValues } => ({
  id: opened.id,
  updates: { ...changedOkrFields(opened, form), ...forced },
  openedKrValues: Object.fromEntries(opened.keyResults.map((k) => [k.id, k.currentValue])),
});

// Filtre les objectifs NON COMPLÉTÉS (les complétés vivent dans leur propre
// écran, « OKR terminés ») selon l'ensemble de catégories actives :
//  - vide  → tous les objectifs non complétés
//  - sinon → ceux dont la catégorie est dans l'ensemble (filtre multi-select,
//            cf. CategoryFilterBar — une racine active y entraîne toutes ses
//            sous-catégories)
export function filterObjectivesByCategories<T extends Pick<OKR, 'completed' | 'category'>>(
  objectives: T[],
  activeCategoryIds: ReadonlySet<string>,
): T[] {
  const notCompleted = objectives.filter((obj) => !obj.completed);
  return activeCategoryIds.size === 0
    ? notCompleted
    : notCompleted.filter((obj) => activeCategoryIds.has(obj.category));
}
