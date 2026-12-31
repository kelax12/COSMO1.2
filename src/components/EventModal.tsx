import React, { useState, useEffect } from "react";
import { useFormDraft } from '@/lib/hooks/use-form-draft';
import { useInvalidShake } from "@/hooks/use-invalid-shake";
import { useModalA11y } from "@/hooks/use-modal-a11y";
import ColorSettingsModal from "./ColorSettingsModal";
import ConfirmDiscardDialog from "./ConfirmDiscardDialog";

// Module tasks - Types
import { Task } from '@/modules/tasks';

// Module events - Types
import { CalendarEvent, EventRecurrence } from '@/modules/events';

// Module categories
import { useCategories } from '@/modules/categories';

import { useTimezonePref, toDisplayISO, fromDisplayISO } from '@/lib/timezone';

export type EventModalMode = 'add' | 'edit' | 'convert';

// Logique pure extraite (cf. event-modal/helpers.ts).
import {
  formatEventDuration,
  headerTitleKey,
  submitButtonKey,
  getMissingEventFields,
  validateEventRange,
} from './event-modal/helpers';
import RecurrenceDaysModal from './event-modal/RecurrenceDaysModal';
import EventModalForm from './event-modal/EventModalForm';
import { useBackdropPress } from './event-modal/useBackdropPress';
import { useT } from '@/i18n/useT';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';

type EventData = {
  title: string;
  start: string;
  end: string;
  color: string;
  notes?: string;
  taskId?: string;
  recurrence?: EventRecurrence;
  recurrenceDays?: number[];
  /** Privé (F-1) : invisible pour la hiérarchie en mode entreprise. */
  isPrivate?: boolean;
};

type EventModalProps = {
  isOpen: boolean;
  onClose: () => void;
  mode: EventModalMode;
  /** Une tâche d'équipe (feuille « Planifier » mobile) n'en a qu'une partie. */
  task?: (Pick<Task, 'id' | 'name'> & Partial<Task>) | null;
  prefilledTimeSlot?: { start: string; end: string };
  event?: CalendarEvent | null;
  /** Une promesse tient la fiche ouverte jusqu'à l'enregistrement : un échec garde la saisie. */
  onAddEvent?: (event: EventData) => void | Promise<unknown>;
  onUpdateEvent?: (eventId: string, eventData: Omit<EventData, 'taskId'>) => void;
  onDeleteEvent?: (eventId: string) => void;
  onDuplicateEvent?: (eventId: string) => void;
  onConvert?: (eventData: EventData) => void;
  /**
   * Panneau rendu À GAUCHE du formulaire, sur écran large uniquement.
   *
   * C'est un emplacement, pas une fonctionnalité : l'EventModal ne sait pas ce
   * qu'on y met (aujourd'hui, la décision à prendre sur un créneau de tâche
   * terminé). Il est rendu DANS l'overlay, donc à l'intérieur du piège de focus
   * déjà posé par cette modale. ❌ Ne jamais le sortir en frère de l'overlay
   * avec son propre `useModalA11y` : la pile du hook fait que seule la
   * dernière surface empilée réagit, et le panneau reprendrait le focus au
   * formulaire (C-53).
   *
   * Masqué sous `md` : sur téléphone il n'y a pas de place à gauche, et la
   * pastille du calendrier reste le seul accès.
   */
  sidePanel?: React.ReactNode;
  /**
   * Liste des champs à verrouiller (lecture seule). Valeurs supportées :
   * 'title', 'startDate', 'endDate'. Permet à l'appelant de figer certains
   * champs pré-remplis (cas d'usage : planifier une habitude → titre +
   * date imposés, seuls horaires et catégorie restent éditables).
   */
  lockedFields?: ('title' | 'startDate' | 'endDate')[];
  /**
   * Événement créé côté « mode entreprise » (ex. manager planifiant dans
   * l'agenda d'un subordonné via MemberAgendaSheet) : visible par la
   * hiérarchie (`isPrivate: false`). Par défaut (espace personnel de
   * l'utilisateur — Agenda, Tâches, Habitudes, OKR…) l'événement est
   * toujours privé, sans choix possible pour l'utilisateur (F-1).
   */
  enterprisePublic?: boolean;
  /**
   * Catégories à proposer pour la couleur — remplace les catégories
   * PERSONNELLES par défaut (`useCategories()`) quand fourni. Sert le mode
   * entreprise (MemberAgendaBody) : les catégories d'entreprise (mig. 111)
   * n'ont rien à voir avec celles du manager qui planifie l'événement, elles
   * ne doivent donc jamais leur être substituées.
   */
  categoriesOverride?: { id: string; name: string; color: string; parentId: string | null }[];
};

/** Les champs après `notes` manquent aux brouillons plus anciens. */
interface EventDraft { title: string; notes: string; color?: string; recurrence?: EventRecurrence; recurrenceDays?: number[] }

const applyDraft = (draft: EventDraft | null | undefined, set: {
  setTitle: (v: string) => void; setNotes: (v: string) => void; setColor: (v: string) => void;
  setRecurrence: (v: EventRecurrence) => void; setRecurrenceDays: (v: number[]) => void;
}) => {
  if (draft?.notes) set.setNotes(draft.notes);
  if (!draft?.title) return;
  set.setTitle(draft.title);
  if (draft.color) set.setColor(draft.color);
  if (draft.recurrence) set.setRecurrence(draft.recurrence);
  if (draft.recurrenceDays) set.setRecurrenceDays(draft.recurrenceDays);
};

/** Un seul enregistrement à la fois : un double clic créerait deux événements. */
const useSaveOnce = () => {
  const savingRef = React.useRef(false);
  return (save: () => void | Promise<unknown>, done: () => void) => {
    if (savingRef.current) return;
    const saving = save();
    if (!(saving instanceof Promise)) { done(); return; }
    savingRef.current = true;
    // Échec : la mutation l'a dit, la saisie reste à l'écran.
    saving.then(done, () => {}).finally(() => { savingRef.current = false; });
  };
};

const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  onClose,
  mode,
  task,
  prefilledTimeSlot,
  event,
  onAddEvent,
  onUpdateEvent,
  onDeleteEvent,
  onDuplicateEvent,
  onConvert,
  sidePanel,
  lockedFields = [],
  enterprisePublic = false,
  categoriesOverride,
}) => {
  // Set pour lookup O(1) — utilisé partout dans le rendu pour disabled/readOnly
  const lockedSet = new Set(lockedFields);
  const { register, trigger, clear, isInvalid } = useInvalidShake();

  // La section Description est masquée par défaut (UX épuré). Visible si :
  //   - mode edit + l'event a déjà des notes (sinon on perdrait visuellement le contenu)
  //   - l'utilisateur clique sur "+ Ajouter un commentaire"
  // Re-évaluée à chaque ouverture, mais PAS à chaque frappe (sinon le focus
  // sauterait quand l'user vide le textarea).
  const [showDescription, setShowDescription] = useState(false);
  useEffect(() => {
    if (isOpen) {
      setShowDescription(Boolean(notes && notes.length > 0));
    }
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `notes` hors deps a dessein : la section Description se decide a
       l OUVERTURE. La relire a chaque frappe replierait la section des que la
       personne vide le champ, et ferait sauter le focus. `notes` ne peut pas
       perimer puisqu il n est lu qu a l instant ou `isOpen` passe a vrai. */
  }, [isOpen]);
  const { t } = useT('eventModal');
  const { pref: tzPref } = useTimezonePref();
  // Toujours appelé (les hooks ne peuvent pas être conditionnels) : son
  // résultat n'est utilisé que si l'appelant n'a pas fourni son propre jeu de
  // catégories via `categoriesOverride` (mode entreprise).
  const { data: personalCategories = [] } = useCategories();
  const categories = categoriesOverride ?? personalCategories;

  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endDate, setEndDate] = useState("");
  const [endTime, setEndTime] = useState("");
  const [notes, setNotes] = useState("");
  const [color, setColor] = useState(categories[0]?.color || "#3B82F6");
  const [recurrence, setRecurrence] = useState<EventRecurrence>('none');
  const [recurrenceDays, setRecurrenceDays] = useState<number[]>([]);
  // Privé (F-1) : aucun choix utilisateur — toujours privé dans l'espace
  // personnel, toujours public (visible hiérarchie) en mode entreprise.
  const isPrivate = !enterprisePublic;
  const [showDaysModal, setShowDaysModal] = useState(false);
  const [prefilledFields, setPrefilledFields] = useState<Set<string>>(new Set());
  const [isColorSettingsOpen, setIsColorSettingsOpen] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // #40 — snapshot des valeurs initiales (mode édition) : une fermeture avec
  // des changements non sauvés demande confirmation. En création, le brouillon
  // (useFormDraft) protège déjà la saisie.
  const initialSnapshotRef = React.useRef<string>('');
  const currentSnapshot = JSON.stringify([title, startDate, startTime, endDate, endTime, notes, color, recurrence, recurrenceDays]);
  const isEditDirty = mode === 'edit' && initialSnapshotRef.current !== '' && currentSnapshot !== initialSnapshotRef.current;
  const guardedClose = () => {
    if (isEditDirty) { setShowDiscardConfirm(true); return; }
    onClose();
  };
  const confirmDiscardClose = () => {
    setShowDiscardConfirm(false);
    onClose();
  };

  // Brouillon de création libre (#47) — titre/notes survivent à une fermeture.
  // Pas la date : rouvrir sur un autre créneau est un choix plus récent.
  const { readDraft, saveDraft } = useFormDraft<EventDraft>('event-create');
  const saveOnce = useSaveOnce();
  useEffect(() => {
    if (isOpen && mode === 'add' && !task?.name && title.trim()) saveDraft({ title, notes, color, recurrence, recurrenceDays });
  }, [isOpen, mode, task?.name, title, notes, color, recurrence, recurrenceDays, saveDraft]);

  // Par ref : un refetch des catégories ne doit pas réinitialiser la saisie.
  const categoriesRef = React.useRef(categories); useEffect(() => { categoriesRef.current = categories; });

  useEffect(() => {
    if (!isOpen) return;

    const prefilled = new Set<string>();

    if (mode === 'edit' && event) {
      setTitle(event.title || "");
      setNotes(event.notes || "");
      setColor(event.color || "#3B82F6");
      setRecurrence(event.recurrence ?? 'none');
      setRecurrenceDays(event.recurrenceDays ?? []);

      // Affichage dans le fuseau choisi : on décale l'instant « vrai » vers le
      // fuseau d'affichage avant d'en extraire date + heure (identité en mode
      // défaut). La sauvegarde retire ce décalage (fromDisplayISO).
      const start = new Date(toDisplayISO(event.start, tzPref));
      const end = new Date(toDisplayISO(event.end, tzPref));

      // Date LOCALE (en-CA) — l'heure vient de toTimeString() (locale) : mixer
      // avec une date UTC décalait l'événement d'un jour à la sauvegarde
      // quand date UTC ≠ date locale (ex. event à 00h30 en France).
      const startD = start.toLocaleDateString("en-CA");
      const startT = start.toTimeString().slice(0, 5);
      const endD = end.toLocaleDateString("en-CA");
      const endT = end.toTimeString().slice(0, 5);
      setStartDate(startD);
      setStartTime(startT);
      setEndDate(endD);
      setEndTime(endT);
      // Snapshot initial (#40) : détecte la saisie non sauvée à la fermeture.
      initialSnapshotRef.current = JSON.stringify([
        event.title || "", startD, startT, endD, endT,
        event.notes || "", event.color || "#3B82F6",
        event.recurrence ?? 'none', event.recurrenceDays ?? [],
      ]);
    } else if (mode === 'add' && task) {
      setRecurrence('none');
      setRecurrenceDays([]);
      setTitle(task.name || "");
      if (task.name) prefilled.add("title");

      if (prefilledTimeSlot) {
        const start = new Date(toDisplayISO(prefilledTimeSlot.start, tzPref));
        const end = new Date(toDisplayISO(prefilledTimeSlot.end, tzPref));
        setStartDate(start.toLocaleDateString("en-CA"));
        setStartTime(start.toTimeString().slice(0, 5));
        setEndDate(end.toLocaleDateString("en-CA"));
        setEndTime(end.toTimeString().slice(0, 5));
        if (task.description) {
          setNotes(task.description || "");
          prefilled.add("notes");
        }
        prefilled.add("startDate");
        prefilled.add("startTime");
        prefilled.add("endDate");
        prefilled.add("endTime");
      } else if (task.id !== "") {
        const now = new Date();
        const todayStr = now.toLocaleDateString("en-CA");
        setStartDate(todayStr);
        setEndDate(todayStr);

        if (task.description) {
          setNotes(task.description || "");
          prefilled.add("notes");
        }

        if (task.estimatedTime) {
          const defaultStart = "12:00";
          setStartTime(defaultStart);
          const startTimeDate = new Date(`${todayStr}T${defaultStart}`);
          const endTimeDate = new Date(startTimeDate.getTime() + task.estimatedTime * 60000);
          setEndTime(endTimeDate.toTimeString().slice(0, 5));
          setEndDate(endTimeDate.toLocaleDateString("en-CA"));
          prefilled.add("endTime");
          prefilled.add("endDate");
          prefilled.add("startTime");
        }
      } else {
        setStartDate("");
        setStartTime("");
        setEndDate("");
        setEndTime("");
        setNotes("");
      }

      // Tâche sans catégorie (ou catégorie disparue) → gris clair, jamais la
      // première catégorie venue : elle n'en a pas.
      setColor(categoriesRef.current.find((cat) => cat.id === task.category)?.color || NO_CATEGORY_COLOR);

      // Brouillon (#47) : restaure titre/notes d'une saisie interrompue
      // (uniquement en création libre — pas quand le titre est pré-rempli).
      if (!task.name) {
        applyDraft(readDraft(), { setTitle, setNotes, setColor, setRecurrence, setRecurrenceDays });
      }
    } else if (mode === 'convert' && task) {
      setTitle(task.name || "");
      setNotes("");
      setRecurrence('none');
      setRecurrenceDays([]);

      // Pré-remplir date + horaires (éditables) pour que la conversion ait des
      // valeurs par défaut sensées. Sans ça, les sélecteurs d'heure restaient
      // vides et la conversion échouait silencieusement (date/heure manquantes).
      const now = new Date();
      const todayStr = now.toLocaleDateString("en-CA");
      setStartDate(todayStr);
      setEndDate(todayStr);

      const defaultStart = "12:00";
      setStartTime(defaultStart);
      const startTimeDate = new Date(`${todayStr}T${defaultStart}`);
      const durationMin = task.estimatedTime && task.estimatedTime > 0 ? task.estimatedTime : 60;
      const endTimeDate = new Date(startTimeDate.getTime() + durationMin * 60000);
      setEndTime(endTimeDate.toTimeString().slice(0, 5));
      setEndDate(endTimeDate.toLocaleDateString("en-CA"));

      setColor(categoriesRef.current.find((cat) => cat.id === task.category)?.color || NO_CATEGORY_COLOR);
    }

    setPrefilledFields(prefilled);
  }, [isOpen, mode, task, event, prefilledTimeSlot, readDraft, tzPref]);

  const SHAKE_KEY: Record<string, string> = {
    title: 'title',
    startDate: 'date',
    endDate: 'date',
    startTime: 'startTime',
    endTime: 'endTime',
  };

  const handleFieldChange = <T,>(field: string, setter: (val: T) => void, value: T) => {
    setter(value);
    if (SHAKE_KEY[field]) clear(SHAKE_KEY[field]);
    if (mode === 'add') {
      setPrefilledFields((prev) => {
        const next = new Set(prev);
        next.delete(field);
        return next;
      });
    }
  };

  const doSave = () => {
    const missing = getMissingEventFields({ title, startDate, endDate, startTime, endTime });
    if (missing.length) {
      trigger(missing);
      return;
    }

    // Les champs date/heure sont saisis dans le fuseau d'affichage : on retire
    // le décalage pour stocker l'instant « vrai » (identité en mode défaut).
    const start = fromDisplayISO(new Date(`${startDate}T${startTime}`).toISOString(), tzPref);
    const end = fromDisplayISO(new Date(`${endDate}T${endTime}`).toISOString(), tzPref);

    const rangeStatus = validateEventRange(start, end);
    if (rangeStatus === 'invalid-date') {
      trigger(['date']);
      return;
    }
    if (rangeStatus === 'end-before-start') {
      trigger(['endTime']);
      return;
    }

    if (mode === 'add' && onAddEvent && task) {
      // Brouillon (#47) : `useCreateEvent` l'efface une fois l'événement en base.
      saveOnce(() => onAddEvent({
        title: title.trim(),
        start,
        end,
        color,
        notes: notes.trim(),
        taskId: task.id,
        recurrence,
        recurrenceDays: recurrence === 'custom' ? recurrenceDays : [],
        isPrivate,
      }), () => { onClose(); resetForm(); });
    } else if (mode === 'edit' && onUpdateEvent && event) {
      onUpdateEvent(event.id, {
        title: title.trim(),
        start,
        end,
        color,
        notes: notes.trim(),
        recurrence,
        recurrenceDays: recurrence === 'custom' ? recurrenceDays : [],
        isPrivate,
      });
    } else if (mode === 'convert' && onConvert) {
      onConvert({
        title: title.trim(),
        start,
        end,
        color,
        notes: notes.trim(),
        recurrence,
        recurrenceDays: recurrence === 'custom' ? recurrenceDays : [],
        isPrivate,
      });
      onClose();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doSave();
  };

  const resetForm = () => {
    setTitle("");
    setNotes("");
    setColor(categories[0]?.color || "#3B82F6");
    setRecurrence('none');
    setRecurrenceDays([]);
  };

  // Suppression directe sans popup de confirmation : le parent (AgendaPage)
  // affiche un toast « Annuler » (undo-toast) qui rend l'action réversible.
  const handleDelete = () => {
    if (event && onDeleteEvent) {
      onDeleteEvent(event.id);
    }
  };

  // Dupliquer (#3) : délégué au parent (création de la copie + toast).
  const handleDuplicate = event && onDuplicateEvent
    ? () => onDuplicateEvent(event.id)
    : undefined;

  const calculateDuration = () => formatEventDuration(startDate, startTime, endDate, endTime);
  // Les helpers rendent des CLÉS, l'écran les met en mots : le module est pur
  // et n'a pas de locale (revue, point 7).
  const getHeaderTitle = () => t(headerTitleKey(mode) as Parameters<typeof t>[0]);
  const getSubmitButtonText = () => t(submitButtonKey(mode) as Parameters<typeof t>[0]);

  // C-53 — piege de focus, restitution au declencheur, Echap et role dialog.
  // Echap passe par `guardedClose`, donc par la MEME garde de brouillon que la
  // croix : fermer au clavier ne doit pas perdre une saisie que le clic aurait
  // protegee.
  const { ref: overlayRef, dialogProps } = useModalA11y<HTMLDivElement>({
    open: isOpen,
    onClose: guardedClose,
    label: t(headerTitleKey(mode) as Parameters<typeof t>[0]),
  });

  const backdrop = useBackdropPress(guardedClose);

  if (!isOpen || (mode === 'edit' && !event)) return null;
  if ((mode === 'add' || mode === 'convert') && !task) return null;

  const isPrefilledMode = mode === 'add';
  const duration = calculateDuration();
  const isMobileFormValid = Boolean(title.trim() && startDate && startTime && endDate && endTime);


  return (
    <>
      <div
        ref={overlayRef}
        {...dialogProps}
        className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/30 backdrop-blur-md md:p-4 opacity-0 animate-modal-backdrop"
        {...backdrop}
      >
        {sidePanel && (
          <div
            className="mr-3 hidden md:block"
            onClick={(e) => e.stopPropagation()}
          >
            {sidePanel}
          </div>
        )}
        <EventModalForm
          mode={mode}
          onClose={guardedClose}
          title={title}
          setTitle={setTitle}
          startDate={startDate}
          setStartDate={setStartDate}
          startTime={startTime}
          setStartTime={setStartTime}
          endDate={endDate}
          setEndDate={setEndDate}
          endTime={endTime}
          setEndTime={setEndTime}
          notes={notes}
          setNotes={setNotes}
          color={color}
          setColor={setColor}
          recurrence={recurrence}
          setRecurrence={setRecurrence}
          recurrenceDays={recurrenceDays}
          setShowDaysModal={setShowDaysModal}
          showDescription={showDescription}
          setShowDescription={setShowDescription}
          setIsColorSettingsOpen={setIsColorSettingsOpen}
          prefilledFields={prefilledFields}
          categories={categories}
          lockedSet={lockedSet}
          register={register}
          isInvalid={isInvalid}
          handleFieldChange={handleFieldChange}
          doSave={doSave}
          handleSubmit={handleSubmit}
          handleDelete={handleDelete}
          handleDuplicate={handleDuplicate}
          getHeaderTitle={getHeaderTitle}
          getSubmitButtonText={getSubmitButtonText}
          duration={duration}
          isMobileFormValid={isMobileFormValid}
          isPrefilledMode={isPrefilledMode}
        />
      </div>

      <ColorSettingsModal
        isOpen={isColorSettingsOpen}
        onClose={() => setIsColorSettingsOpen(false)}
      />

      <ConfirmDiscardDialog
        isOpen={showDiscardConfirm}
        onCancel={() => setShowDiscardConfirm(false)}
        onConfirm={confirmDiscardClose}
      />

      {/* Modal de sélection des jours de répétition (récurrence personnalisée) */}
      <RecurrenceDaysModal
        isOpen={showDaysModal}
        onClose={() => setShowDaysModal(false)}
        recurrenceDays={recurrenceDays}
        setRecurrenceDays={setRecurrenceDays}
        setRecurrence={setRecurrence}
      />

    </>
  );
};

export default EventModal;
