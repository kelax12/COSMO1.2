// Habillage COSMO de FullCalendar 7 (thème Classic + nos classes).
// FullCalendar 7 ne pose plus aucune classe `fc-*` stable : chaque partie reçoit ici une classe
// `cosmo-fc-*`, stylée dans `src/index.css` § FullCalendar. Les couleurs passent par les variables
// `--fc-classic-*`, posées sur `.cosmo-fc` (`scopeClass` : couvre aussi le popover et la copie
// glissée, rendus hors de la racine).
// ❌ Cibler une classe `fc-classic-*` : ce sont des noms hachés, ils changent d'une version à l'autre.
import { joinClassNames, type CalendarOptions } from '@fullcalendar/react';

/** Jour de la semaine en classe (`cosmo-fc-dow-3` = mercredi) : cible des tutoriels. */
const dayClass = (info: { isToday: boolean; dow: number }) =>
  joinClassNames('cosmo-fc-day', `cosmo-fc-dow-${info.dow}`, info.isToday && 'cosmo-fc-today');

/** Options d'habillage communes à tous les calendriers de l'app (agenda perso, agenda d'un membre). */
export const COSMO_CALENDAR_SKIN = {
  className: 'cosmo-fc',
  scopeClass: 'cosmo-fc',
  borderless: true,
  /** Vue visible : `.cosmo-fc-view-timeGridWeek`, etc. (lu par l'audit a11y e2e). */
  viewClass: (info: { view: { type: string } }) => `cosmo-fc-view cosmo-fc-view-${info.view.type}`,
  dayHeaderClass: 'cosmo-fc-day-header',
  dayHeaderInnerClass: 'cosmo-fc-day-header-inner',
  /** Case de la vue Mois : `.cosmo-fc-cell`. */
  dayCellClass: (info: { isToday: boolean; dow: number }) => joinClassNames(dayClass(info), 'cosmo-fc-cell'),
  /** Colonne d'un jour en vue horaire (Jour, 2J, Semaine) : `.cosmo-fc-lane[data-date]`. */
  dayLaneClass: (info: { isToday: boolean; dow: number }) => joinClassNames(dayClass(info), 'cosmo-fc-lane'),
  dayCellTopInnerClass: (info: { isOther: boolean }) => joinClassNames('cosmo-fc-day-number', info.isOther && 'cosmo-fc-day-other'),
  slotHeaderClass: (info: { isMinor: boolean }) => joinClassNames('cosmo-fc-slot-header', info.isMinor && 'cosmo-fc-slot-minor'),
  slotHeaderInnerClass: 'cosmo-fc-slot-header-inner',
  /** Ligne horaire : `.cosmo-fc-slot[data-time]`. */
  slotLaneClass: (info: { isMinor: boolean }) => joinClassNames('cosmo-fc-slot', info.isMinor && 'cosmo-fc-slot-minor'),
  moreLinkClass: 'cosmo-fc-more-link',
  nowIndicatorLineClass: 'cosmo-fc-now-line',
  nowIndicatorHeaderClass: 'cosmo-fc-now-arrow',
} satisfies CalendarOptions;

/** Classe d'un évènement : base commune, liseré de conflit, aperçu de sélection recolorable. */
export function cosmoEventClass(base: string, info: { isMirror: boolean }, conflict = false): string {
  return joinClassNames('cosmo-fc-event', base, conflict && 'event-conflict', info.isMirror && 'cosmo-fc-mirror');
}
