// ═══════════════════════════════════════════════════════════════════
// ACTIONS SUR UN ÉVÉNEMENT — créer, modifier, supprimer, dupliquer
// ═══════════════════════════════════════════════════════════════════
//
// Extrait d'`AgendaPage`. Motif : le cliquet d'architecture
// (`src/architecture.guard.test.ts`) est un budget de lignes qui ne remonte
// jamais, et l'externalisation des chaînes (R-05) l'a de nouveau dépassé. La
// réponse documentée du dépôt est de compenser par un découpage, pas de
// relever le plafond. Ce bloc est cohérent : six gestionnaires qui ferment
// tous les mêmes modales et ne parlent qu'aux mutations d'événements.
//
// Deux règles y survivent, et ce sont les deux raisons de ne pas simplifier :
//
//   - supprimer UNE occurrence d'un événement récurrent n'efface rien : on
//     ajoute sa date aux `exceptions` du master. L'annulation retire cette
//     date, et l'occurrence réapparaît.
//   - dupliquer RETIRE le `taskId`. Deux événements portant le même feraient
//     échouer la résolution par id+taskId ailleurs (glisser, clic, redimension)
//     et l'un des deux serait modifié à la place de l'autre, en silence.

import { useEffect } from 'react';
import { showUndoToast } from '@/lib/undo-toast';
import { findNextFreeSlot } from './free-slot';
import type {
  CalendarEvent,
  CreateEventInput,
  UpdateEventInput,
} from '@/modules/events';

interface AgendaEventActionsDeps {
  events: CalendarEvent[];
  /** Événements déjà mis en forme pour le calendrier (recherche de créneau libre). */
  calendarEvents: { start: string; end: string }[];
  /** Clé (`occurrenceKey`) de l'occurrence cliquée, `null` hors récurrence. */
  selectedInstanceDate: string | null;

  /** Tenue quand l'événement est enregistré : la fiche attend, puis se ferme. */
  createEvent: (input: CreateEventInput) => Promise<unknown>;
  setOccurrenceRemoved: (id: string, key: string, removed: boolean) => void;
  updateEvent: (id: string, updates: UpdateEventInput, onSuccess?: () => void) => void;
  deleteEvent: (id: string) => void;
  /** Recrée l'événement sous SON identifiant (R-08). */
  restoreEvent: (event: CalendarEvent) => void;

  closeAddModal: () => void;
  closeEditModal: () => void;
  openAddModal: (slot: { start: string; end: string }) => void;
  unselectCalendar: () => void;

  /** Libellés, traduits par l'appelant. */
  labels: {
    occurrenceDeleted: string;
    eventDeleted: string;
    /** Suffixe du titre d'une copie, ex. « (copie) ». */
    copySuffix: string;
  };
}

const minuteOf = (iso: string): number => Math.floor(Date.parse(iso) / 60_000);

/**
 * Ce que la fiche a changé. Tout renvoyer déplacerait à son ancienne heure un
 * événement décalé entre-temps sur un autre appareil. Les heures se comparent
 * à la minute, la précision de la fiche.
 */
export function changedEventFields(opened: CalendarEvent, form: UpdateEventInput): UpdateEventInput {
  const defaults: Partial<CalendarEvent> = { notes: '', recurrence: 'none', recurrenceDays: [], isPrivate: false };
  return Object.fromEntries(Object.entries(form).filter(([key, value]) => {
    const field = key as keyof CalendarEvent;
    const before = opened[field] ?? defaults[field];
    if (field === 'start' || field === 'end') return minuteOf(value as string) !== minuteOf(before as string);
    return JSON.stringify(value) !== JSON.stringify(before);
  }));
}

export function useAgendaEventActions({
  events,
  calendarEvents,
  selectedInstanceDate,
  createEvent,
  setOccurrenceRemoved,
  updateEvent,
  deleteEvent,
  restoreEvent,
  closeAddModal,
  closeEditModal,
  openAddModal,
  unselectCalendar,
  labels,
}: AgendaEventActionsDeps) {
  // Rien n'est fermé ici : `EventModal` se ferme au succès (`handleCloseAddModal`).
  const handleAddEvent = (eventData: CreateEventInput) =>
    createEvent({ ...eventData, taskId: eventData.taskId || undefined });

  const handleUpdateEvent = (eventId: string, eventData: UpdateEventInput) => {
    const opened = events.find((e) => e.id === eventId);
    const updates = opened ? changedEventFields(opened, eventData) : eventData;
    if (Object.keys(updates).length === 0) return closeEditModal();
    // Fermée au succès : sur un échec, la saisie reste à l'écran.
    updateEvent(eventId, updates, closeEditModal);
  };

  const handleDeleteEvent = (eventId: string) => {
    const master = events.find((e) => e.id === eventId);
    const isRecurring = master && (master.recurrence ?? 'none') !== 'none';
    const instanceDate = selectedInstanceDate;

    if (isRecurring && instanceDate && master) {
      // Une seule occurrence : sa date entre dans les exceptions du master.
      setOccurrenceRemoved(eventId, instanceDate, true);
      showUndoToast(labels.occurrenceDeleted, () => {
        // Annulation : on retire la date, l'occurrence réapparaît.
        setOccurrenceRemoved(eventId, instanceDate, false);
      });
    } else if (master) {
      deleteEvent(eventId);
      // L'identifiant revient avec l'événement (R-08) : les liens `taskId` et
      // les références de l'agenda pointeraient sinon dans le vide.
      showUndoToast(labels.eventDeleted, () => restoreEvent(master));
    }
    closeEditModal();
  };

  /** Copie aux mêmes horaires, SANS le `taskId` (cf. en-tête). */
  const handleDuplicateEvent = (eventId: string) => {
    const source = events.find((e) => e.id === eventId);
    if (!source) return;
    const { id: _id, taskId: _taskId, ...rest } = source;
    // L'échec est déjà dit par la mutation.
    createEvent({ ...rest, title: `${source.title} ${labels.copySuffix}` } as CreateEventInput).catch(() => {});
    closeEditModal();
  };

  /** « Nouveau » sans plage sélectionnée : propose le prochain créneau libre. */
  const handleOpenAddModal = () => openAddModal(findNextFreeSlot(calendarEvents));

  const handleCloseAddModal = () => {
    closeAddModal();
    setTimeout(unselectCalendar, 100);
  };

  // Onglet « Créer » (`MobileCreateSheet`) : l'unique point de création de l'agenda mobile.
  useEffect(() => {
    const handler = (e: Event) => { e.preventDefault(); handleOpenAddModal(); };
    window.addEventListener('open-agenda-create', handler);
    return () => window.removeEventListener('open-agenda-create', handler);
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `handleOpenAddModal` est redefini a chaque rendu ; il lit
       `calendarEvents`, qui EST dans la liste. L ecouteur ne peut donc pas
       ouvrir la modale sur un agenda perime, et dependre du handler
       reabonnerait `open-agenda-create` a chaque rendu. */
  }, [calendarEvents]);

  return {
    handleAddEvent,
    handleUpdateEvent,
    handleDeleteEvent,
    handleDuplicateEvent,
    handleOpenAddModal,
    handleCloseAddModal,
  };
}
