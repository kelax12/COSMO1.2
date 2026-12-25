// ═══════════════════════════════════════════════════════════════════
// task-table/helpers — formatters purs partagés par list.tsx, TaskCard.tsx
// et TaskRow (desktop). Aucune logique métier (filtrage/tri = task-filtering.ts).
// ═══════════════════════════════════════════════════════════════════
import { format } from 'date-fns';
import { translator } from '@/i18n/useT';
// Alias : ce module exporte déjà son propre `formatDate` (helper métier qui
// accepte une chaîne et gère l'absence de date).
import { formatDate as formatDateIntl, getDateLocale } from '@/i18n/format';
import { daysUntilDeadline, deadlineDayKey, isOverdue } from '@/lib/deadline';
import { formatDurationMinutes } from '@/lib/duration';

/** Clé de jour → Date locale, pour formater le jour VÉCU et pas l'instant. */
const dayKeyToLocalDate = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const formatDate = (dateString: string | undefined) => {
  try {
    if (!dateString) return '—';
    return format(new Date(dateString), 'dd/MM/yyyy', { locale: getDateLocale() });
  } catch {
    return '—';
  }
};

// Échéance « intelligente » (#28) : relative sous ±7 jours (« Aujourd'hui »,
// « Demain », « mer. », « il y a 2 j »), absolue au-delà. « dans 3 j » demande
// zéro calcul mental là où « 12 juil. » en demande un — sur chaque ligne.
export const formatDeadlineSmart = (dateString: string | undefined): string => {
  if (!dateString) return '—';
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return '—';
  // L'écart se compte en JOURS vécus dans le fuseau retenu, pas entre deux
  // minuits calculés en heure machine : « Aujourd'hui » s'affichait « Hier »
  // pour tout décalage négatif (risque R-01).
  const diffDays = daysUntilDeadline(dateString);
  // Ce module lit DEJA la locale active (`getDateLocale`, `formatDateIntl`) :
  // ces quatre libelles etaient les seuls a rester en francais au milieu d'une
  // fonction par ailleurs traduite.
  const { t } = translator('common');
  if (diffDays === 0) return t('relativeDay.today');
  if (diffDays === 1) return t('relativeDay.tomorrow');
  if (diffDays === -1) return t('relativeDay.yesterday');
  if (diffDays < 0 && diffDays > -7) return t('relativeDay.daysAgo', { count: -diffDays });
  // 2–6 jours : jour de la semaine, sans ambiguïté dans cette fenêtre.
  if (diffDays > 1 && diffDays < 7) {
    return format(dayKeyToLocalDate(deadlineDayKey(dateString)), 'EEEE', { locale: getDateLocale() });
  }
  return formatDateIntl(d, { day: 'numeric', month: 'long' });
};

/**
 * Retard EXPRIMÉ, pas déduit — maquette 87.
 *
 * La carte mobile affichait « 17/09/2026 » en rouge : elle demandait au
 * lecteur de faire lui-même la soustraction pour savoir de combien il est en
 * retard, sur chaque ligne. Le calcul est fait ici.
 *
 * ⚠️ N'a de sens que sur une tâche RÉELLEMENT en retard (`isTaskOverdue`) :
 * appelée sur une échéance future, elle rendrait « en retard de -3 j ».
 * L'appelant décide, cette fonction se contente de formater.
 */
export const formatOverdueSince = (dateString: string | null | undefined): string => {
  if (!dateString) return '—';
  const lateBy = -daysUntilDeadline(dateString);
  if (!Number.isFinite(lateBy) || lateBy <= 0) return formatDeadlineSmart(dateString);
  const { tp } = translator('common');
  return tp('relativeDay.overdueBy', lateBy);
};

/**
 * Le retard tel qu'une ligne mobile l'écrit : « 3 jours de retard », ou
 * « 3 jours » sous un titre de section qui dit déjà « En retard ».
 */
export const formatLate = (dateString: string | null | undefined, short = false): string => {
  if (!dateString) return '';
  const lateBy = -daysUntilDeadline(dateString);
  if (!Number.isFinite(lateBy) || lateBy <= 0) return formatDeadlineSmart(dateString);
  return translator('common').tp(short ? 'relativeDay.days' : 'relativeDay.late', lateBy);
};

// Durée « 1 h 30 » / « 45 min » / « 2 h » (maquette 139, `@/lib/duration`).
export const formatDuration = (minutes: number | undefined): string => {
  if (!minutes || minutes <= 0) return '—';
  return formatDurationMinutes(minutes);
};

// En retard = échéance d'un JOUR RÉVOLU. L'ancienne comparaison d'instants
// (`new Date(deadline) < new Date()`) faisait basculer une tâche due
// aujourd'hui en rouge dès 00 h 01, puisque son minuit était déjà passé.
export const isTaskOverdue = (deadline: string | undefined, completed: boolean): boolean =>
  isOverdue(deadline, completed);
