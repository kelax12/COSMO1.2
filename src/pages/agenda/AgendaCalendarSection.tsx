// La SURFACE calendrier de l'agenda (C-09).
// FRONTIÈRE : seul fichier de la page à connaître FullCalendar. Il reçoit événements et rappels ; il ignore mutations, modales, panneau des tâches, revue des créneaux.
// Vit ici : le décalage d'AFFICHAGE du fuseau choisi (`shiftEventsForDisplay`, les rappels retirent le décalage à la frontière), la détection des conflits d'horaire (liseré), l'avatar de l'auteur d'un événement créé par un autre.
// ⚠️ Les deux calendriers coexistent dans le DOM (desktop masqué en CSS sur mobile) : `AGENDA_CALENDAR_ID` n'est porté que par l'un des deux (deux `id` identiques rendraient le lien d'évitement indéterminé).
import React from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/react/daygrid';
import timeGridPlugin from '@fullcalendar/react/timegrid';
import interactionPlugin from '@fullcalendar/react/interaction';
import type { CalendarRef, DateClickInfo, EventReceiveInfo, EventResizeDoneInfo, DateSelectInfo, EventClickInfo, EventDropInfo, DatesSetInfo, EventInput, EventApi } from '@fullcalendar/react';
// Données de locale FullCalendar : sans elles `firstDay` retombe sur l'anglais (semaine commençant le DIMANCHE). Un import par langue de l'app (`BCP47_TAG`, l'anglais est intégré) : `locales-all` pèse ~10 kB gzip en v7, au-delà du plafond de `vendor-calendar`. Une langue ajoutée à l'app s'ajoute ici.
// Thème : Classic (FullCalendar 7 n'embarque plus de CSS) ; nos couleurs passent par ses variables et nos classes, dans `src/index.css` § FullCalendar.
import frLocale from '@fullcalendar/react/locales/fr';
import esLocale from '@fullcalendar/react/locales/es';
import hrLocale from '@fullcalendar/react/locales/hr';
import classicTheme from '@fullcalendar/react/themes/classic';
import '@fullcalendar/react/skeleton.css';
import '@fullcalendar/react/themes/classic/theme.css';
import '@fullcalendar/react/themes/classic/palette.css';
import { motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { format } from 'date-fns';
import { CheckSquare, Check } from 'lucide-react';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { getDateLocale, getIntlTag } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { useOrgMembers, useActiveOrganization } from '@/modules/organizations';
import { useAuth } from '@/modules/auth/AuthContext';
import { EVENT_TEXT_COLOR, getInitialScrollTime, shiftEventsForDisplay, type FullCalendarEvent } from './calendar-events';
import { dayCellNameFromContent } from '@/lib/fullcalendar-a11y';
import { COSMO_CALENDAR_SKIN, cosmoEventClass } from '@/lib/fullcalendar-theme';
import { useTimezonePref, displayNow } from '@/lib/timezone';
import { type MobileView, mobileCalendarStyles, MobileDayStrip } from './MobileAgenda';
import type { MobileZoomOrder } from './useAgendaMobileView';
import { useFocusableScrollers } from './useFocusableScrollers';

/** Cible du lien d'évitement du panneau des tâches : conteneur du calendrier DESKTOP uniquement. */
export const AGENDA_CALENDAR_ID = 'agenda-calendar';

const CALENDAR_PLUGINS = [classicTheme, dayGridPlugin, timeGridPlugin, interactionPlugin];
const CALENDAR_LOCALES = [frLocale, esLocale, hrLocale];

/** Même forme que dans `useAgendaEventDrag` : FullCalendar n'exporte pas ce type. */
type EventDragArg = { event: EventApi; el?: HTMLElement; jsEvent?: UIEvent | null };

interface AgendaCalendarSectionProps {
  /** Événements DÉJÀ mis en forme pour FullCalendar (récurrences dépliées) : la page les calcule, le flux d'édition en a besoin aussi. */
  calendarEvents: FullCalendarEvent[];
  isMobile: boolean;
  /** Remonte une nouvelle clé pour forcer FullCalendar à se reconstruire. */
  desktopKey: number;
  mobileKey: number;
  desktopRef: React.RefObject<CalendarRef | null>;
  mobileRef: React.RefObject<CalendarRef | null>;
  currentView: string;
  mobileViewMode: MobileView;
  mobileSelectedDate: Date;
  onMobileSelectDate: (date: Date) => void;
  /** Ordre de zoom Mois → Jour : porte le point touché en coordonnées viewport, converti ici en origine de transformation. */
  mobileZoom: MobileZoomOrder | null;
  /** Pas de temps du zoom desktop, et son intervalle d'étiquettes. */
  slotDuration: string;
  slotLabelInterval: string;
  onDateSelect: (selectInfo: DateSelectInfo) => void;
  onMobileDateSelect: (selectInfo: DateSelectInfo) => void;
  /** Tap sur une case : c'est LUI qui bascule Mois → Jour au doigt (cf. hook). */
  onMobileDateClick: (info: DateClickInfo) => void;
  onEventClick: (clickInfo: EventClickInfo) => void;
  onEventDragStart: (info: EventDragArg) => void;
  onEventDragStop: (info: EventDragArg) => void;
  onEventDrop: (dropInfo: EventDropInfo) => void;
  onEventResize: (resizeInfo: EventResizeDoneInfo) => void;
  onEventReceive: (receiveInfo: EventReceiveInfo) => void;
  onDesktopDatesSet: (info: DatesSetInfo) => void;
  onMobileDatesSet: (info: DatesSetInfo) => void;
  /** Pastille « ce créneau attend une décision », rendue par la PAGE : un emplacement, ce fichier ne sait rien de ce qu'elle ouvre (la frontière du haut tient). `null` pour un événement qui n'attend rien. */
  renderReviewBadge?: (eventId: string) => React.ReactNode;
}

/** Titre d'un événement mobile : blanc, comme sur le bureau (`EVENT_TEXT_COLOR`). */
const eventTextColor = (_color: string) => EVENT_TEXT_COLOR;

/** Repli d'un événement sans couleur : l'accent PLEIN et son texte prévu. */
const FALLBACK_EVENT_BG = 'rgb(var(--color-accent-solid))';

const UNSELECT_CANCEL =
  '.modal-overlay,.modal-content,input,textarea,select,button,.cosmo-fc-event,[data-radix-popper-content-wrapper]';

const AgendaCalendarSection = ({
  calendarEvents,
  isMobile,
  desktopKey,
  mobileKey,
  desktopRef,
  mobileRef,
  currentView,
  mobileViewMode,
  mobileSelectedDate,
  onMobileSelectDate,
  mobileZoom,
  slotDuration,
  slotLabelInterval,
  onDateSelect,
  onMobileDateSelect,
  onMobileDateClick,
  onEventClick,
  onEventDragStart,
  onEventDragStop,
  onEventDrop,
  onEventResize,
  onEventReceive,
  onDesktopDatesSet,
  onMobileDatesSet,
  renderReviewBadge,
}: AgendaCalendarSectionProps) => {
  const { t } = useT('agenda');
  const { user } = useAuth();
  const { pref: tzPref } = useTimezonePref();
  const { activeOrg } = useActiveOrganization();
  // Membres de l'org active : sert à résoudre l'avatar de l'AUTEUR d'un
  // événement (créé par un manager) pour distinguer perso / pro dans l'agenda.
  const { data: orgMembers = [] } = useOrgMembers(activeOrg?.id);
  const memberById = React.useMemo(() => {
    const m = new Map<string, (typeof orgMembers)[number]>();
    for (const om of orgMembers) m.set(om.userId, om);
    return m;
  }, [orgMembers]);

  // Locale FullCalendar suivant la langue de l'app. L'étiquette BCP 47 pilote aussi le PREMIER JOUR de la semaine (lundi en `fr-FR`, dimanche en `en-US`). `headerToolbar` à `false` : aucun `buttonText` à traduire (`AgendaDesktopHeader`).
  const calendarLocale = getIntlTag();

  // Décale les instants dans le fuseau d'affichage choisi (heure personnalisée) ; seul le calendrier voit les instants décalés, ses callbacks retirent le décalage (fromDisplayISO).
  const allCalendarEvents = shiftEventsForDisplay(calendarEvents, tzPref) as EventInput[];
  // « Maintenant » et heure de scroll dans le fuseau choisi pour rester cohérent
  // avec les événements décalés (l'indicateur d'heure courante suit le fuseau).
  const calendarNow = tzPref.mode === 'manual' ? () => displayNow(tzPref) : undefined;
  const calendarScrollTime = getInitialScrollTime(displayNow(tzPref));

  // Conflits (#21) : ids des événements horaires qui se chevauchent.
  const conflictIds = React.useMemo(() => {
    const ids = new Set<string>();
    const sorted = [...calendarEvents].sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        if (sorted[j].start >= sorted[i].end) break;
        ids.add(sorted[i].id);
        ids.add(sorted[j].id);
      }
    }
    return ids;
  }, [calendarEvents]);

  // Contenu d'un événement : titre, avatar de l'auteur s'il n'est pas moi (mode entreprise), indicateurs en haut à droite.
  // Deux indicateurs jamais fusionnés : l'icône TÂCHE (état permanent, informative, non cliquable) et la pastille « ! » (état transitoire : créneau terminé sans décision, elle PORTE une action).
  const renderEventInner = (
    title: string,
    createdBy: string | undefined,
    centered: boolean,
    eventId: string,
    hasTask: boolean,
    needsReview: boolean,
    taskDone: boolean,
    /** Mobile : couleur en APLAT, texte blanc, sans avatar (maquettes 161 retirée, 169). Le bloc FullCalendar reste transparent (`cosmo-event-tinted`). */
    tint?: string,
  ) => {
    // Maquette 169 : pas d'avatar dans le bloc sur mobile (deux couleurs dans
    // un centimètre carré) ; l'auteur reste dans le détail de l'événement.
    const author = !tint && createdBy && createdBy !== user?.id ? memberById.get(createdBy) : undefined;
    return (
      <div
        className={`relative h-full w-full flex items-center gap-1 p-1 text-xs cursor-pointer ${centered ? 'justify-center' : ''} ${tint ? 'rounded-lg px-1.5' : ''}`}
        style={tint ? { backgroundColor: tint, color: tint === FALLBACK_EVENT_BG ? 'rgb(var(--color-accent-solid-foreground))' : eventTextColor(tint) } : undefined}
      >
        {author && (
          <span className="shrink-0 rounded-full ring-1 ring-white/70" title={t('event.addedBy', { name: author.displayName })}>
            <MemberAvatar avatar={author.avatar} name={author.displayName} size={16} />
          </span>
        )}
        <span
          // Bureau : la couleur vient de `textColor` (calendar-events.ts), que
          // FullCalendar pose sur le bloc ; un `text-white` ici l'écrasait.
          className={`font-medium truncate leading-tight ${centered ? 'text-center' : ''} ${hasTask ? 'pr-5' : ''}`}
        >
          {title}
        </span>
        {hasTask && (
          <span className="absolute top-0.5 right-0.5 flex flex-col items-center gap-0.5">
            {/* Informatif : `pointer-events-none` pour que le clic traverse
                jusqu'au bloc, qui ouvre l'événement comme partout ailleurs. */}
            {/* Même icône que l'entrée « Tâches » de la barre de navigation
                (`Layout.tsx`) : c'est la même notion, elle doit se reconnaître.
                Taille +20% en diagonale par rapport au premier jet (12px de
                côté → 14,4px) — demandé explicitement, la pastille en dessous
                reçoit le même facteur. */}
            <CheckSquare
              className={`h-[14.4px] w-[14.4px] shrink-0 pointer-events-none ${tint ? 'text-[rgb(var(--color-text-secondary))]' : 'opacity-75'}`}
              aria-label={t('event.linkedToTask')}
            />
            {/* Le clic ne doit pas remonter au bloc : il ouvrirait l'EventModal
                par-dessus le menu qu'on vient juste de demander. */}
            {needsReview && renderReviewBadge && (
              <span onClick={(e) => e.stopPropagation()}>{renderReviewBadge(eventId)}</span>
            )}
            {/* Tâche déjà validée : check vert à la place de la pastille.
                Les deux conditions ne sont jamais vraies ensemble
                (`findDoneTaskEvents` exige `task.completed`,
                `findOverdueTaskSlots` l'exclut) — pas de `!needsReview` requis
                ici, mais explicite pour que ça reste vrai si l'une des deux
                définitions bouge un jour. Purement informatif, comme l'icône
                tâche au-dessus : pas de menu, rien à décider une fois la tâche
                faite. */}
            {!needsReview && taskDone && (
              <span
                className="flex h-[19.2px] w-[19.2px] shrink-0 items-center justify-center rounded-full bg-emerald-500 text-white shadow ring-1 ring-emerald-900/30"
                title={t('event.taskDone')}
                aria-label={t('event.taskDone')}
              >
                <Check className="h-3 w-3 pointer-events-none" aria-hidden="true" strokeWidth={3} />
              </span>
            )}
          </span>
        )}
      </div>
    );
  };

  const isMonthView = mobileViewMode === 'dayGridMonth';

  // ── Animation de bascule Mois → Jour (MOBILE UNIQUEMENT) ──
  // La grille du jour s'ouvre depuis la case touchée (agrandissement centré sur le doigt, retour à l'échelle 1). Contrôles impératifs et non une `key` : une `key` REMONTERAIT `<FullCalendar>`, or la bascule s'appuie sur `api.changeView` pour ne PAS démonter (`handleMobileSelectDate`).
  const mobileShellRef = React.useRef<HTMLDivElement>(null);
  const zoomControls = useAnimationControls();
  const reduceMotion = useReducedMotion();
  const zoomToken = mobileZoom?.token ?? 0;
  // Miroir du point touché, lu QUE dans l'effet déclenché par le token (en dépendance, il rejouerait l'animation). Une ref ne périme pas : réassignée au rendu qui précède l'effet.
  const zoomPointRef = React.useRef(mobileZoom);
  zoomPointRef.current = mobileZoom;

  // C-119 : défileurs FullCalendar focalisables (WebKit ne le fait pas seul).
  const desktopShellRef = React.useRef<HTMLDivElement>(null);
  const scrollerLabel = t('nav.calendarScroller');
  useFocusableScrollers(mobileShellRef, scrollerLabel, isMobile);
  useFocusableScrollers(desktopShellRef, scrollerLabel);

  React.useEffect(() => {
    if (!zoomToken) return;
    // 🔴 Sous `prefers-reduced-motion`, `MotionConfig` n'EXÉCUTE pas les transforms mais laisse la valeur de départ posée : aucune clé de transform dans ce cas (src/lib/motion-safe.ts).
    if (reduceMotion) {
      zoomControls.set({ opacity: 1 });
      return;
    }
    const shell = mobileShellRef.current;
    const rect = shell?.getBoundingClientRect();
    const point = zoomPointRef.current;
    // Origine = le doigt, ramené dans le repère du conteneur. Sans point
    // exploitable (clavier, ou tap hors cadre), on retombe au centre.
    const origin =
      rect && rect.width > 0 && rect.height > 0 && point && point.x >= 0
        ? `${clampPercent(((point.x - rect.left) / rect.width) * 100)}% ${clampPercent(
            ((point.y - rect.top) / rect.height) * 100,
          )}%`
        : '50% 50%';
    zoomControls.set({ opacity: 0, scale: 1.14, transformOrigin: origin });
    void zoomControls.start({
      opacity: 1,
      scale: 1,
      transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
    });
  }, [zoomToken, reduceMotion, zoomControls]);


  // Label du jour sélectionné
  const mobileDayLabel = (() => {
    const raw = format(mobileSelectedDate, 'EEEE d MMMM yyyy', { locale: getDateLocale() });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  })();

  return (
    <>
      {/* ── MOBILE : bandeau jours + label (masqué en vue mois) ── */}
      {!isMonthView && (
        <div
          data-tutorial-id="agenda-mobile-day-strip"
          className="md:hidden border-b shrink-0"
          style={{ backgroundColor: 'rgb(var(--color-surface))', borderColor: 'rgb(var(--color-border))' }}
        >
          <MobileDayStrip selectedDate={mobileSelectedDate} onSelectDate={onMobileSelectDate} />
          <p
            className="text-center pb-2 text-sm font-medium"
            style={{ color: 'rgb(var(--color-text-secondary))' }}
          >
            {mobileDayLabel}
          </p>
        </div>
      )}

      {/* ── MOBILE CALENDAR ── */}
      {isMobile && (
        <motion.div
          ref={mobileShellRef}
          animate={zoomControls}
          data-tutorial-id="agenda-mobile-calendar"
          // Pas de `pb` : le conteneur `flex-1` s'arrête au-dessus de la tab bar, le FAB `fixed` flotte sans réduire le calendrier.
          className="md:hidden mobile-calendar flex-1 overflow-hidden"
        >
          <FullCalendar
            key={mobileKey}
            ref={mobileRef}
            {...COSMO_CALENDAR_SKIN}
            plugins={CALENDAR_PLUGINS}
            initialView={mobileViewMode}
            initialDate={mobileSelectedDate}
            headerToolbar={false}
            dayHeaders={false}
            views={{
              timeGrid2Day: { type: 'timeGrid', duration: { days: 2 } },
            }}
            events={allCalendarEvents}
            editable={true}
            droppable={true}
            selectable={true}
            selectMirror={true}
            height="100%"
            locales={CALENDAR_LOCALES}
            locale={calendarLocale}
            slotMinTime="00:00:00"
            slotMinHeight={26}
            slotMaxTime="24:00:00"
            scrollTime={calendarScrollTime}
            now={calendarNow}
            allDaySlot={false}
            nowIndicator={true}
            eventDisplay="block"
            eventLongPressDelay={250}
            selectLongPressDelay={250}
            slotDuration="00:30:00"
            slotHeaderInterval="01:00:00"
            snapDuration="00:15:00"
            slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
            select={onMobileDateSelect}
            // 🔴 Indispensable : au doigt un tap court ne produit AUCUN `select` (`selectLongPressDelay={250}`) ; ce rappel fait basculer Mois → Jour sur téléphone. Ne pas le retirer.
            dateClick={onMobileDateClick}
            eventClick={onEventClick}
            eventDragStart={onEventDragStart}
            eventDragStop={onEventDragStop}
            eventDrop={onEventDrop}
            eventResize={onEventResize}
            eventReceive={onEventReceive}
            unselectAuto={true}
            unselectCancel={UNSELECT_CANCEL}
            datesSet={onMobileDatesSet}
            dayCellDidMount={dayCellNameFromContent}
            eventContent={(eventInfo) =>
              renderEventInner(
                eventInfo.event.title,
                eventInfo.event.extendedProps?.createdBy as string | undefined,
                false,
                eventInfo.event.id,
                Boolean(eventInfo.event.extendedProps?.taskId),
                Boolean(eventInfo.event.extendedProps?.needsReview),
                Boolean(eventInfo.event.extendedProps?.taskDone),
                eventInfo.event.color || FALLBACK_EVENT_BG,
              )
            }
            eventClass={(arg) => cosmoEventClass('rounded-lg shadow-sm border-0 cursor-pointer cosmo-event-tinted', arg, conflictIds.has(arg.event.id))}
          />
          <style>{mobileCalendarStyles}</style>
        </motion.div>
      )}

      {/* ── DESKTOP CALENDAR (hidden on mobile) ── */}
      <motion.div
        initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.3 }}
        className="hidden md:flex flex-1 p-2 lg:p-6 min-w-0 overflow-hidden"
      >
        <div className="rounded-xl shadow-lg border h-full w-full overflow-hidden focus:outline-none"
          id={AGENDA_CALENDAR_ID}
          tabIndex={-1}
          data-tutorial-id="agenda-calendar-grid"
          data-guide-id="perso-agenda-grid"
          style={{ backgroundColor: 'rgb(var(--calendar-bg))', borderColor: 'rgb(var(--calendar-border))' }}>
          <div ref={desktopShellRef} className="p-2 lg:p-6 h-full w-full overflow-hidden">
            <FullCalendar
              key={desktopKey}
              ref={desktopRef}
              {...COSMO_CALENDAR_SKIN}
              plugins={CALENDAR_PLUGINS}
              initialView={currentView}
              headerToolbar={false}
              events={allCalendarEvents}
              editable={true}
              droppable={true}
              eventStartEditable={true}
              eventDurationEditable={true}
              selectable={true}
              selectMirror={true}
              dayMaxEvents={false}
              weekends={true}
              height="100%"
              locales={CALENDAR_LOCALES}
              locale={calendarLocale}
              slotMinTime="00:00:00"
              slotMinHeight={26.5}
              slotMaxTime="24:00:00"
              scrollTime={calendarScrollTime}
              now={calendarNow}
              allDaySlot={false}
              nowIndicator={true}
              eventDisplay="block"
              eventLongPressDelay={250}
              selectLongPressDelay={250}
              dayHeaderFormat={{ weekday: 'short', day: 'numeric' }}
              slotHeaderFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }}
              slotDuration={slotDuration}
              slotHeaderInterval={slotLabelInterval}
              snapDuration={slotDuration}
              select={onDateSelect}
              eventClick={onEventClick}
              eventDragStart={onEventDragStart}
              eventDragStop={onEventDragStop}
              eventDrop={onEventDrop}
              eventResize={onEventResize}
              eventReceive={onEventReceive}
              datesSet={onDesktopDatesSet}
              dayCellDidMount={dayCellNameFromContent}
              unselectAuto={true}
              unselectCancel={UNSELECT_CANCEL}
              eventContent={(eventInfo) =>
                renderEventInner(
                  eventInfo.event.title,
                  eventInfo.event.extendedProps?.createdBy as string | undefined,
                  true,
                  eventInfo.event.id,
                  Boolean(eventInfo.event.extendedProps?.taskId),
                  Boolean(eventInfo.event.extendedProps?.needsReview),
                  Boolean(eventInfo.event.extendedProps?.taskDone),
                )
              }
              eventClass={(arg) => cosmoEventClass('rounded-lg shadow-sm border-0 cursor-pointer hover:shadow-md transition-all hover:scale-105', arg, conflictIds.has(arg.event.id))}
            />
          </div>
        </div>
      </motion.div>
    </>
  );
};

/** Borne un pourcentage d'origine de transformation dans [0, 100]. */
function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export default AgendaCalendarSection;
