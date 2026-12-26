// ═══════════════════════════════════════════════════════════════════
// Quel jour, et sous quelle forme, le calendrier MOBILE affiche
//
// FRONTIÈRE : ce hook ne sait rien des événements, des tâches, ni d'aucune
// mutation. Il porte une date, un mode de vue, et la clé de remontage qui
// force FullCalendar à se reconstruire quand la vue change — trois valeurs
// qui ne parlaient qu'entre elles au milieu de la page.
//
// ⚠️ En vue Mois, un tap sur un jour bascule en vue Jour au lieu d'ouvrir la
// carte de création rapide. C'est la seule règle métier d'affichage de ce
// fichier, et elle est ici parce qu'elle dépend du mode de vue, que rien
// d'autre ne connaît.
//
// 🔴 Cette bascule DOIT écouter `dateClick`, pas seulement `select`.
// `selectLongPressDelay={250}` impose un appui MAINTENU de 250 ms pour qu'un
// doigt produise un `select` : au tap court — le seul geste qu'un utilisateur
// fait sur une case de mois — `select` ne part jamais et rien ne se passait.
// À la souris les deux partent, ce qui rendait le défaut invisible sur un
// navigateur de bureau, même en largeur mobile, tant que l'émulation tactile
// n'était pas active. Les deux chemins convergent vers `enterDayView`.
//
// Extrait (C-09). `dateClick` + animation de bascule : .
// ═══════════════════════════════════════════════════════════════════
import { useRef, useState } from 'react';
import { addWeeks, isSameMonth } from 'date-fns';
import type { CalendarRef } from '@fullcalendar/react';
import type { DateSelectInfo, DatesSetInfo } from '@fullcalendar/react';
import type { DateClickInfo } from '@fullcalendar/react';
import type { MobileView } from './MobileAgenda';

interface Params {
  /** Comportement de sélection hors vue Mois (carte de création rapide). */
  onDateSelect: (selectInfo: DateSelectInfo) => void;
  /** Recalage de la fenêtre d'événements chargée quand la plage visible bouge. */
  applyVisibleRange: (rangeStart: Date, rangeEnd: Date) => void;
}

/**
 * Ordre de zoom envoyé à la surface calendrier quand on bascule Mois → Jour.
 *
 * `token` change à chaque bascule (c'est lui qui REJOUE l'animation, une date
 * identique deux fois de suite devant quand même s'animer). `x`/`y` sont les
 * coordonnées VIEWPORT du doigt : la surface les convertit en origine de
 * transformation dans son propre repère, parce qu'elle seule connaît son DOM.
 */
export interface MobileZoomOrder {
  token: number;
  x: number;
  y: number;
}

export function useAgendaMobileView({ onDateSelect, applyVisibleRange }: Params) {
  const mobileCalendarRef = useRef<CalendarRef>(null);
  const [mobileSelectedDate, setMobileSelectedDate] = useState<Date>(() => new Date());
  const [mobileCalendarKey, setMobileCalendarKey] = useState(0);
  const [mobileViewMode, setMobileViewMode] = useState<MobileView>('timeGridDay');
  const [mobileZoom, setMobileZoom] = useState<MobileZoomOrder | null>(null);
  // Compteur, et non `Date.now()` : deux bascules dans la même milliseconde
  // donnaient le même token, et l'animation ne rejouait pas (vu en CI le
  //, témoin dans le test).
  const zoomSeq = useRef(0);

  // Miroir SYNCHRONE de `mobileViewMode`. À la souris, `select` ET `dateClick`
  // partent tous les deux sur le même clic ; `mobileViewMode` n'est pas encore
  // à jour dans le second appel (setState est asynchrone), donc la bascule
  // serait demandée deux fois et l'animation repartirait de zéro au milieu.
  const viewModeRef = useRef<MobileView>('timeGridDay');

  const applyViewMode = (view: MobileView) => {
    viewModeRef.current = view;
    setMobileViewMode(view);
  };

  const handleMobileSetView = (view: MobileView) => {
    // Le mois affiché commence le 1er : en le quittant, on arrive sur aujourd'hui s'il y est.
    const today = new Date();
    const landing = viewModeRef.current === 'dayGridMonth' && isSameMonth(mobileSelectedDate, today) ? today : mobileSelectedDate;
    applyViewMode(view);
    // La clé remonte le calendrier sur `initialDate` : l'état doit déjà porter la date d'arrivée.
    setMobileSelectedDate(landing);
    mobileCalendarRef.current?.getApi().changeView(view, landing);
    setMobileCalendarKey((prev) => prev + 1);
  };

  const handleMobileSelectDate = (date: Date) => {
    setMobileSelectedDate(date);
    const api = mobileCalendarRef.current?.getApi();
    if (!api) return;
    // 🔴 Ne PAS passer par `handleMobileSetView` ici : son `setMobileCalendarKey`
    // force un REMONTAGE complet de `<FullCalendar key={mobileKey}>` — le
    // `api.gotoDate(date)` juste en dessous s'exécute alors sur la référence
    // de l'instance qui va être démontée (React n'a pas encore ré-attaché la
    // ref à la nouvelle instance dans ce même appel synchrone), une course
    // qui laissait parfois la vue Jour s'ouvrir sans se caler sur le jour
    // cliqué en vue Mois. `api.changeView` change la vue SANS démonter —
    // seul `mobileViewMode` (état d'affichage du sélecteur) est mis à jour.
    if (viewModeRef.current !== 'timeGridDay' && viewModeRef.current !== 'timeGrid2Day') {
      api.changeView('timeGridDay');
      applyViewMode('timeGridDay');
    }
    api.gotoDate(date);
  };

  /**
   * Bascule Mois → Jour sur la date touchée, avec l'ordre de zoom qui va avec.
   * Point de convergence de `dateClick` (tap) et de `select` (appui maintenu) :
   * le premier des deux à passer fait la bascule, le second retombe sur le
   * garde-fou de `viewModeRef` et ne fait rien.
   */
  const enterDayView = (date: Date, jsEvent: UIEvent | MouseEvent | null) => {
    if (viewModeRef.current !== 'dayGridMonth') return;
    const point = pointerOf(jsEvent);
    zoomSeq.current += 1;
    setMobileZoom({ token: zoomSeq.current, x: point.x, y: point.y });
    mobileCalendarRef.current?.getApi().unselect();
    handleMobileSelectDate(date);
  };

  // Vue Mois : un tap sur un jour bascule en vue Jour sur cette date, au lieu
  // d'ouvrir la carte de création rapide (comportement `onDateSelect`).
  const handleMobileDateClick = (info: DateClickInfo) => {
    if (viewModeRef.current !== 'dayGridMonth') return;
    enterDayView(info.date, info.jsEvent);
  };

  const handleMobileDateSelect = (selectInfo: DateSelectInfo) => {
    if (viewModeRef.current === 'dayGridMonth') {
      enterDayView(selectInfo.start, selectInfo.jsEvent);
      return;
    }
    const hour = hourFrom(selectInfo);
    if (hour) { mobileCalendarRef.current?.getApi().select(selectInfo.start, hour); return; }
    onDateSelect(selectInfo);
  };

  /** Période d'à côté : un mois en vue Mois, une semaine sinon (comme un balayage du bandeau). */
  const handleMobileStep = (direction: 1 | -1) => {
    if (viewModeRef.current !== 'dayGridMonth') {
      handleMobileSelectDate(addWeeks(mobileSelectedDate, direction));
      return;
    }
    const api = mobileCalendarRef.current?.getApi();
    if (direction === 1) api?.next(); else api?.prev();
  };

  const handleMobileDatesSet = (info: DatesSetInfo) => {
    setMobileSelectedDate(info.view.currentStart);
    applyVisibleRange(info.start, info.end);
  };

  return {
    mobileCalendarRef,
    mobileSelectedDate,
    mobileCalendarKey,
    setMobileCalendarKey,
    mobileViewMode,
    mobileZoom,
    handleMobileSetView,
    handleMobileSelectDate,
    handleMobileDateClick,
    handleMobileDateSelect,
    handleMobileStep,
    handleMobileDatesSet,
  };
}

const MINUTE = 60_000;

/**
 * Un appui maintenu sans glisser ne couvre qu'un pas de grille (15 min) : il vaut
 * une heure, bornée à minuit. Rend `null` quand la plage est déjà la bonne.
 */
function hourFrom({ start, end }: { start: Date; end: Date }): Date | null {
  if (end.getTime() - start.getTime() > 15 * MINUTE) return null;
  const midnight = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1).getTime();
  const hour = Math.min(start.getTime() + 60 * MINUTE, midnight);
  return hour > end.getTime() ? new Date(hour) : null;
}

/**
 * Point de contact de l'événement d'origine, en coordonnées viewport.
 *
 * Un tap au doigt arrive en `TouchEvent` : `clientX` n'y est PAS sur
 * l'événement mais sur chaque `Touch`, et la liste `touches` est déjà vide au
 * `touchend`, d'où `changedTouches`. Sans point exploitable (clavier), on
 * retourne `-1, -1` : la surface retombe alors sur un zoom centré.
 */
function pointerOf(jsEvent: UIEvent | MouseEvent | null): { x: number; y: number } {
  const touch = (jsEvent as TouchEvent | null)?.changedTouches?.[0];
  if (touch) return { x: touch.clientX, y: touch.clientY };
  const mouse = jsEvent as MouseEvent | null;
  if (mouse && typeof mouse.clientX === 'number' && (mouse.clientX !== 0 || mouse.clientY !== 0)) {
    return { x: mouse.clientX, y: mouse.clientY };
  }
  return { x: -1, y: -1 };
}
