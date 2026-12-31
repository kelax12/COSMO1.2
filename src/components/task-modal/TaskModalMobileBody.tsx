// ═══════════════════════════════════════════════════════════════════
// TaskModalMobileBody — corps full-screen iOS de TaskModal sur mobile
// ═══════════════════════════════════════════════════════════════════
//
// Extrait de TaskModal.tsx (god component 2350 lignes). Découplé du parent
// via l'interface explicite `MobileBodyProps` : il ne lit aucun état du
// parent par closure, tout passe par les props → déplacement sûr.

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { getDateLocale } from '@/i18n/format';
import { Bookmark, Check, UserPlus } from 'lucide-react';
import { haptic } from '@/components/mobile';
import { formatLate, isTaskOverdue } from '@/components/task-table/helpers';
import { useTasks, useToggleTaskComplete } from '@/modules/tasks';
import { Calendar } from '@/components/ui/calendar';
import { useBottomSheet } from '@/hooks/use-bottom-sheet';
import { useInvalidShake } from '@/hooks/use-invalid-shake';
import { useCreateCategory } from '@/modules/categories';
import type { Category } from '@/modules/categories';
import AddToListModal from '@/components/AddToListModal';
import { SectionCard, CellSeparator, Cell } from './primitives';
import { MobileChoiceSheet } from './MobileActionSheet';
import TaskModalCategorySheet from './TaskModalCategorySheet';
import MobileCollaboratorsSheet from './MobileCollaboratorsSheet';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { isImageAvatar, isEmojiAvatar } from '@/lib/avatar';
import { buildDatePresets } from '@/lib/date-presets';
import SubtaskChecklist from './SubtaskChecklist';
import TaskStateFields from './TaskStateFields';
import TaskVisibilityField from './TaskVisibilityField';
import TaskDependenciesSection from './TaskDependenciesSection';
import DescriptionField from '@/components/DescriptionField';
import { RECURRENCE_OPTIONS } from './constants';
import TaskDurationField from './TaskDurationField';
import TaskPrioritySegmented from './TaskPrioritySegmented';
import { useT } from '@/i18n/useT';

export interface MobileBodyProps {
  formData: {
    name: string; priority: number; category: string;
    deadline: string; estimatedTime: number | string;
    completed: boolean; bookmarked: boolean; isFromOKR: boolean;
    krId: string;
    recurrence: import('@/modules/tasks').TaskRecurrence;
    subtasks?: import('@/modules/tasks').Subtask[];
    description?: string;
  };
  handleInputChange: (field: string, value: string | number | boolean) => void;
  /** Section Description masquée par défaut — même système que le corps
   *  desktop (TaskSheet.tsx) et EventModal. */
  showDescription: boolean;
  setShowDescription: React.Dispatch<React.SetStateAction<boolean>>;
  /** Création : remonte les sous-tâches saisies vers le formData parent (#12). */
  onSubtasksChange?: (subtasks: import('@/modules/tasks').Subtask[]) => void;
  categories: Category[];
  lists: Array<{ id: string; name: string; color: string; taskIds: string[]; type?: string; smartRule?: string; isDefault?: boolean; position?: number }>;
  selectedListIds: string[];
  listColorOptions: { value: string; color: string }[];
  collaborators: string[];
  pendingInvitesLocal: string[];
  emailInput: string;
  setEmailInput: React.Dispatch<React.SetStateAction<string>>;
  inputError: string | null;
  friends: Array<{ id: string; userId?: string; name: string; email: string; avatar?: string }>;
  filteredFriends: Array<{ id: string; userId?: string; name: string; email: string; avatar?: string }>;
  sentRequests: Array<{ id: string; email: string }>;
  collabIdOf: (f: { id: string; userId?: string }) => string;
  displayInfo: (id: string) => { name: string; email?: string; avatar?: string; isPending: boolean };
  handleAddEmail: () => void;
  handleRemoveCollaborator: (id: string) => void;
  toggleCollaborator: (id: string) => void;
  createCategoryMutation: ReturnType<typeof useCreateCategory>;
  handleSave: () => void;
  handleClose: () => void;
  handleDelete: () => void;
  isCreating: boolean;
  isLoading: boolean;
  isFormValid: () => boolean;
  taskId?: string;
  autoOpenCollaborators?: boolean;
  /** L'utilisateur courant est-il propriétaire de la tâche ? (sinon vue
   *  destinataire en lecture seule pour les collaborateurs) */
  isTaskOwner: boolean;
  /** auth.uid du propriétaire (pour badge « Propriétaire »). */
  ownerId?: string;
  /** friend_ids des collaborateurs en attente d'acceptation (badge « Envoyé »). */
  pendingShareIds: Set<string>;
  /** Crée la tâche à la volée (création) pour générer le lien d'invitation. */
  onGenerateShareLink: () => Promise<string | null>;
}

/** Petit avatar rond (photo, emoji ou initiales) — devant un nom de
 *  collaborateur/ami dans les listes de la feuille Collaborateurs. */
const MiniAvatar: React.FC<{ name: string; avatar?: string }> = ({ name, avatar }) => {
  const initials = name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase();
  return (
    <Avatar className="size-7 shrink-0">
      {isImageAvatar(avatar) ? <AvatarImage src={avatar} alt="" /> : null}
      <AvatarFallback className="bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))] text-caption font-bold">
        {isEmojiAvatar(avatar) ? <span className="text-xs">{avatar}</span> : initials}
      </AvatarFallback>
    </Avatar>
  );
};

/** Valeur d'une ligne : gris, pas bleu (maquette 151). Le bleu reste aux actions. */
const valueClass = 'text-[rgb(var(--color-text-secondary))]';

/** Cartes Statut / État et Visibilité de la fiche mobile, sorties du corps pour sa longueur. */
const TaskStateCards: React.FC<{ taskId: string }> = ({ taskId }) => (
  <>
    <SectionCard className="mt-4"><div className="px-4 py-3"><TaskStateFields taskId={taskId} /></div></SectionCard>
    <TaskVisibilityField taskId={taskId} card />
  </>
);

/** Terminer (ou rouvrir) la tâche sans quitter la fiche des yeux ; terminer la referme. */
const FinishTaskBar: React.FC<{ taskId: string; onDone: () => void }> = ({ taskId, onDone }) => {
  const { t } = useT('tasks');
  const { data: tasks = [] } = useTasks();
  const toggle = useToggleTaskComplete();
  const task = tasks.find((item) => item.id === taskId);
  if (!task) return null;
  return (
    <div className="m-paper shrink-0 px-gutter pt-2.5 pb-[max(env(safe-area-inset-bottom),16px)]">
      <button
        type="button"
        disabled={toggle.isPending}
        onClick={() => { haptic(12); toggle.mutate(taskId); if (!task.completed) onDone(); }}
        className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full bg-[rgb(var(--color-accent-solid))] text-body font-semibold text-[rgb(var(--color-accent-solid-foreground))]"
      >
        <Check size={20} strokeWidth={2.6} aria-hidden="true" />
        {t(task.completed ? 'focus.reopen' : 'focus.finish')}
      </button>
    </div>
  );
};

const TaskModalMobileBody: React.FC<MobileBodyProps> = ({
  formData, handleInputChange, onSubtasksChange,
  showDescription, setShowDescription,
  categories, lists, selectedListIds, listColorOptions,
  collaborators, pendingInvitesLocal: _pendingInvitesLocal, emailInput, setEmailInput, inputError,
  friends: _friends, filteredFriends, sentRequests: _sentRequests, collabIdOf, displayInfo,
  handleAddEmail, handleRemoveCollaborator, toggleCollaborator,
  createCategoryMutation,
  handleSave, handleClose, handleDelete, isCreating, isLoading, isFormValid,
  taskId, autoOpenCollaborators, isTaskOwner, ownerId, pendingShareIds, onGenerateShareLink,
}) => {
  const { t, tp } = useT('taskModal');
  const { t: tCommon } = useT('common');
  const { t: tOv } = useT('overlays');
  const [showCategorySheet, setShowCategorySheet] = useState(false);
  const [showRecurrenceSheet, setShowRecurrenceSheet] = useState(false);
  const nameRef = React.useRef<HTMLTextAreaElement>(null);
  const [showListsModal, setShowListsModal] = useState(false);
  const [showCollabSheet, setShowCollabSheet] = useState(false);
  // Ouvre directement la feuille Collaborateurs quand le modal est demandé
  // pour le partage (bouton « ajouter un collaborateur » d'une tâche).
  useEffect(() => {
    if (autoOpenCollaborators) setShowCollabSheet(true);
  }, [autoOpenCollaborators]);
  const [showDeadlinePicker, setShowDeadlinePicker] = useState(false);
  const [cellErrors, setCellErrors] = useState<Record<string, boolean>>({});
  const { sheetRef, sheetDragProps } = useBottomSheet(handleClose);
  const { register, trigger, clear, isInvalid } = useInvalidShake();

  const isValid = isFormValid();
  const deadlineDate = formData.deadline ? new Date(formData.deadline + 'T12:00:00') : undefined;

  const handleCreateOrSave = () => {
    const nameOk = formData.name.trim().length >= 1;
    // Priorité + catégorie facultatives : seul le nom bloque.
    setCellErrors({ name: !nameOk });
    if (nameOk) {
      handleSave();
      return;
    }
    trigger(['name']);
    // Maquette 154 : « Créer » grisé ne dit pas pourquoi ; le curseur, si.
    nameRef.current?.focus();
  };

  return (
    <motion.div ref={sheetRef} {...sheetDragProps} data-tone="tasks" className="flex flex-col h-full w-full rounded-t-3xl bg-[rgb(var(--tone))] overflow-hidden">

      {/* ── Header ── */}
      <div className="m-on-tone shrink-0" style={{ paddingTop: '10px' }}>
        <div className="flex justify-center pb-2">
          <div className="w-9 h-1 rounded-full bg-[rgb(var(--color-text-primary)/0.45)]" />
        </div>
        <div className="flex items-center justify-between px-4 h-11">
          <button type="button" onClick={handleClose} className="min-h-touch min-w-[64px] text-left text-body">
            {tCommon('actions.cancel')}
          </button>
          <span className="text-body font-medium">
            {isCreating ? t('form.headingCreate') : t('form.headingEditShort')}
          </span>
          <button
            type="button"
            onClick={handleCreateOrSave}
            disabled={isLoading}
            // Maquette 154 : sans nom, « Créer » se lit comme indisponible.
            aria-disabled={!isValid}
            className={`min-h-touch min-w-[64px] text-right text-body font-semibold transition-opacity ${isValid ? '' : 'opacity-60'}`}
          >
            {isLoading ? '…' : isCreating ? t('common.create') : t('common.validate')}
          </button>
        </div>
      </div>

      {/* ── Scroll area ── */}
      <div className="flex-1 overflow-y-auto" data-scroll-area>
        <div className="min-h-full flex flex-col gap-0 px-gutter">

          {/* ── Nom ── Maquette 398 : le titre de la fiche, en grand sur la
              couleur, et il passe à la ligne. Un `textarea` calé sur un double
              invisible : la hauteur suit le texte sans mesure en JS. Le cadre
              d'erreur reste porté par le conteneur. */}
          <div className="m-on-tone pb-6 pt-4">
          {!isCreating && isTaskOverdue(formData.deadline || undefined, formData.completed) && <p className="mb-1 text-body font-medium first-letter:uppercase">{formatLate(formData.deadline)}</p>}
          <div
            ref={register('name')}
            className={`m-headline grid rounded-xl transition-[box-shadow] ${isInvalid('name') ? 'ring-2 ring-[rgb(var(--color-text-primary))]' : ''}`}
          >
            <span aria-hidden="true" className="invisible whitespace-pre-wrap [grid-area:1/1]">{`${formData.name || t('form.namePlaceholder')} `}</span>
            <textarea
              ref={nameRef}
              rows={1}
              enterKeyHint="done"
              value={formData.name}
              // Un nom tient sur une ligne en base : Entrée valide la saisie, un collage perd ses retours.
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
              onChange={(e) => { handleInputChange('name', e.target.value.replace(/\s*\n+\s*/g, ' ')); clear('name'); }}
              placeholder={t('form.namePlaceholder')}
              aria-label={t('form.namePlaceholder')}
              autoFocus={isCreating}
              style={{ border: 'none' }}
              aria-invalid={cellErrors.name || undefined}
              className="m-title-input no-input-chrome w-full resize-none overflow-hidden bg-transparent p-0 [grid-area:1/1] placeholder:text-[rgb(var(--color-text-primary)/0.7)] focus:outline-none focus:ring-0"
            />
          </div>
          </div>

          <div className="m-sheet m-fiche">

          {/* ── Note ── Maquette 155 : sous le nom, une ligne qui grandit avec
              le texte. En modification elle réservait ~170 px pour une ligne. */}
          {showDescription ? (
            <DescriptionField
              value={formData.description ?? ''}
              onChange={(value) => handleInputChange('description', value)}
              autoGrow
              autoFocus={!formData.description}
              placeholder={t('form.descriptionPlaceholder')}
              className="w-full text-body bg-transparent focus:outline-none focus:ring-0 text-[rgb(var(--color-text-primary))] placeholder-[rgb(var(--color-text-muted))] resize-none py-1"
              style={{ border: 'none' }}
            />
          ) : (
            <button
              type="button"
              onClick={() => setShowDescription(true)}
              className="flex items-center min-h-11 w-full text-body text-[rgb(var(--color-text-muted))]"
            >
              {t('form.addNote')}
            </button>
          )}

          {/* Maquette 156 : plus d'intitulés en capitales (DÉTAILS,
              DESCRIPTION, ORGANISATION, SOUS-TÂCHES, COLLABORATION). Trois
              groupes séparés par l'espace : planifier, ranger, associer. */}
          <div className="h-4" />

          {/* ── Planifier ── */}
          <SectionCard>
            {/* Échéance */}
            <Cell
              label={t('fields.deadline')}
              value={
                formData.deadline
                  ? <span className={valueClass}>{format(new Date(formData.deadline + 'T12:00:00'), 'd MMM', { locale: getDateLocale() })}</span>
                  : <span className="text-[rgb(var(--color-text-muted))]">{t('common.none')}</span>
              }
              onTap={() => setShowDeadlinePicker(prev => !prev)}
            />
            <AnimatePresence>
              {showDeadlinePicker && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col">
                    {/* Presets (#25) : un tap au lieu de trois */}
                    <div className="flex flex-wrap gap-1.5 px-4 pt-3">
                      {buildDatePresets().map((preset) => (
                        <button
                          key={preset.labelKey}
                          type="button"
                          onClick={() => { handleInputChange('deadline', preset.value); setShowDeadlinePicker(false); }}
                          className="px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))]"
                        >
                          {tOv(preset.labelKey)}
                        </button>
                      ))}
                    </div>
                    <div className="overflow-hidden">
                      <Calendar
                        mode="single"
                        selected={deadlineDate} defaultMonth={deadlineDate}
                        onSelect={(date) => {
                          if (!date) return;
                          handleInputChange('deadline', format(date, 'yyyy-MM-dd'));
                          setShowDeadlinePicker(false);
                        }}
                        locale={getDateLocale()}
                        className="w-full [--cell-size:2.25rem]"
                      />
                    </div>
                    {formData.deadline && (
                      <button
                        type="button"
                        onClick={() => { handleInputChange('deadline', ''); setShowDeadlinePicker(false); }}
                        className="w-full text-center text-[14px] text-red-500 py-3 border-t border-[rgb(var(--color-border))]"
                      >
                        {t('form.clearDate')}
                      </button>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            {/* Récurrence (#26) — visible dès qu'une échéance est posée.
                🔴 Un `<select>` natif ne s'aligne pas de façon fiable sur les
                autres lignes malgré `appearance-none` : l'UA stylesheet garde
                un padding/line-height propre à `<select>` que rien ne
                garantit identique à celui d'un `<span>` — vérifié « pas
                aligné » sur un vrai iPhone alors que la capture avait l'air
                bonne. Un `Cell` + feuille d'options, comme Priorité et
                Catégorie juste au-dessus, RÉUTILISE le même composant :
                l'alignement ne peut pas diverger, c'est le même code qui le
                rend. */}
            {formData.deadline && (
              <>
                <CellSeparator />
                <Cell
                  label={t('fields.repeat')}
                  value={
                    <span className={valueClass}>
                      {t(RECURRENCE_OPTIONS.find(o => o.value === formData.recurrence)?.labelKey ?? 'fields.recurrenceNever')}
                    </span>
                  }
                  onTap={() => setShowRecurrenceSheet(true)}
                />
              </>
            )}
            <CellSeparator />
            {/* Durée — maquette 153 (cf. `TaskDurationField`). */}
            <TaskDurationField
              value={formData.estimatedTime}
              onChange={(minutes) => handleInputChange('estimatedTime', minutes)}
            />
          </SectionCard>

          <div className="h-4" />

          {/* ── Ranger ── */}
          <div ref={register('details')} className={`rounded-2xl transition-[box-shadow] ${isInvalid('details') ? 'ring-2 ring-red-500' : ''}`}>
          <SectionCard>
            {/* Priorité — maquette 157 : choisie sur place (elle ouvrait une
                sous-feuille pour un chiffre). Facultative : retoucher le cran
                choisi l'efface. Seuls P1 et P2 se teintent (maquette 145). */}
            <TaskPrioritySegmented
              value={formData.priority}
              invalid={!!cellErrors.priority}
              onChange={(level) => { handleInputChange('priority', level); setCellErrors((prev) => ({ ...prev, priority: false })); }}
            />
            <CellSeparator />
            {/* Catégorie — maquette 158 : le point suffit, le nom en clair. */}
            <Cell
              label={<span className={cellErrors.category ? 'text-red-500' : ''}>{t('fields.category')}</span>}
              value={(() => {
                const cat = categories.find(c => c.id === formData.category);
                if (!cat) return <span className="text-[rgb(var(--color-text-muted))]">{t('common.choose')}</span>;
                return (
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: cat.color }} />
                    <span className="text-[rgb(var(--color-text-primary))]">{cat.name}</span>
                  </span>
                );
              })()}
              onTap={() => setShowCategorySheet(true)}
            />
            <CellSeparator />
            {/* Listes */}
            <Cell
              label={t('form.lists')}
              value={(() => {
                const inLists = taskId ? lists.filter(l => l.taskIds.includes(taskId)) : lists.filter(l => selectedListIds.includes(l.id));
                if (inLists.length === 0) return <span className="text-[rgb(var(--color-text-muted))]">{t('common.none')}</span>;
                if (inLists.length === 1) return <span className={valueClass}>{inLists[0].name}</span>;
                return <span className={valueClass}>{tp('form.listsCount', inLists.length)}</span>;
              })()}
              onTap={() => setShowListsModal(true)}
              showChevron={!!taskId}
            />
            {/* Sélecteur « Résultat clé » retiré à la demande utilisateur —
                lien tâche↔KR géré via l'auto-liaison depuis la page OKR. */}
            <CellSeparator />
            {/* Favori — toggle iOS */}
            <div data-row="" className="flex items-center justify-between px-4 min-h-11">
              <span className="flex items-center gap-2 text-body text-[rgb(var(--color-text-primary))]">
                <Bookmark size={16} className="text-[rgb(var(--color-text-muted))]" />
                {/* 🔴 Ce libellé était écrit EN DUR, en français, au milieu
                    d'un corps de modale par ailleurs entièrement traduit.
                    `i18n:scan` ne pouvait pas le voir : il exige une PHRASE
                    (au moins deux mots) pour ne pas remonter la moitié de la
                    configuration du dépôt. Un mot seul lui échappe. */}
                {t('form.bookmark')}
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={formData.bookmarked}
                aria-label={formData.bookmarked ? t('form.bookmarkRemove') : t('form.bookmarkAdd')}
                onClick={() => handleInputChange('bookmarked', !formData.bookmarked)}
                // Maquette 98 : la piste ÉTEINTE était `--color-hover`
                // (#2f353b en thème Gris) sur une surface de carte à #2b3137,
                // soit quatre points d'écart : les deux états ne se
                // distinguaient que par la POSITION de la pastille, un écart
                // de 20 px sur le seul interrupteur de l'écran. La piste
                // éteinte passe à `--color-border-strong`, qui se voit.
                // ❌ Ne pas la remettre sur `--color-hover` : c'est la couleur
                // d'un survol, pas celle d'un contour.
                className={`relative w-[51px] h-[31px] rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  formData.bookmarked
                    ? 'bg-[rgb(var(--color-accent-solid))]'
                    : 'bg-[rgb(var(--color-border-strong))]'
                }`}
              >
                <motion.span
                  layout
                  transition={{ type: 'spring', stiffness: 700, damping: 35 }}
                  className="absolute top-[2px] w-[27px] h-[27px] rounded-full bg-white shadow-md"
                  style={{ left: formData.bookmarked ? 'calc(100% - 29px)' : '2px' }}
                />
              </button>
            </div>
          </SectionCard>
          </div>

          {/* Statut et État (mig. 214) — édition : enregistrés à chaque choix. */}
          {/* Statut et état, puis visibilité sur le profil (maquette 407, mig. 270, propriétaire seul). */}
          {!isCreating && taskId && <TaskStateCards taskId={taskId} />}
          <div className="h-4" />

          {/* ── Associer ── sous-tâches (maquette 159 : une ligne, plus un
              carré bleu plein) et personnes (maquette 160). */}
          <SectionCard>
            {((!isCreating && taskId) || (isCreating && onSubtasksChange)) && (
              <>
                <div className="px-1">
                  {!isCreating && taskId ? (
                    <SubtaskChecklist taskId={taskId} hideLabel variant="line" />
                  ) : (
                    <SubtaskChecklist hideLabel variant="line" value={formData.subtasks ?? []} onChange={onSubtasksChange} />
                  )}
                  {/* Dépendances (édition seulement : une arête référence deux
                      tâches, la seconde n'existe pas encore en création). */}
                  {!isCreating && taskId && <TaskDependenciesSection taskId={taskId} />}
                </div>
                <CellSeparator />
              </>
            )}
            {/* Maquette 160 : « Collaborateurs 0 › » se lisait comme un compte
                de rien. Sans personne : « Inviter quelqu'un ». */}
            {collaborators.length > 0 ? (
              <Cell
                label={t('form.collaborators')}
                value={<span className={valueClass}>{collaborators.length}</span>}
                onTap={() => setShowCollabSheet(true)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowCollabSheet(true)}
                data-row="" className="w-full flex items-center gap-2.5 px-4 min-h-11 text-body text-[rgb(var(--color-accent))] active:bg-[rgb(var(--color-hover))]"
              >
                <UserPlus size={18} aria-hidden="true" />
                {t('form.inviteSomeone')}
              </button>
            )}
          </SectionCard>

          {/* ── Supprimer (édition uniquement) — remis à la
              demande utilisateur, après Collaboration, même gabarit que la
              cellule Collaborateurs ci-dessus (min-h-11, pleine largeur). */}
          {!isCreating && (
            <>
              <div className="h-2" />
              <SectionCard>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={isLoading}
                  data-row="" className="w-full flex items-center justify-center min-h-11 text-body text-[rgb(var(--color-danger-text))] active:bg-[rgb(var(--color-hover))] disabled:opacity-50 transition-colors"
                >
                  {t('form.deleteTask')}
                </button>
              </SectionCard>
            </>
          )}

          </div>
        </div>
      </div>

      {/* ── Terminer ── l'action de la fiche, sous le pouce (maquette 398). */}
      {!isCreating && taskId && <FinishTaskBar taskId={taskId} onDone={handleClose} />}

      {/* ── Action sheet : Répéter ── */}
      <MobileChoiceSheet
        open={showRecurrenceSheet}
        title={t('fields.repeat')}
        onClose={() => setShowRecurrenceSheet(false)}
        options={RECURRENCE_OPTIONS.map((opt) => ({ value: opt.value, label: t(opt.labelKey) }))}
        selected={formData.recurrence}
        onSelect={(value) => { handleInputChange('recurrence', value); setShowRecurrenceSheet(false); }}
      />

      {/* ── Action sheet : Catégorie — arbre repliable (chevron bleu, indenté),
          contrairement aux feuilles Priorité/Répéter ci-dessus qui restent des
          listes plates : seule celle-ci a une hiérarchie à représenter, et c'est
          ce qui lui vaut son propre fichier (C-75). */}
      <TaskModalCategorySheet
        open={showCategorySheet}
        onClose={() => setShowCategorySheet(false)}
        categories={categories}
        selectedId={formData.category}
        onSelect={(categoryId) => { handleInputChange('category', categoryId); setShowCategorySheet(false); }}
        onCreated={(categoryId) => {
          handleInputChange('category', categoryId);
          setCellErrors((prev) => ({ ...prev, category: false }));
          setShowCategorySheet(false);
        }}
        createCategoryMutation={createCategoryMutation}
        listColorOptions={listColorOptions}
      />

      {/* ── Modal Listes (composant existant) ── */}
      {taskId && (
        <AddToListModal
          isOpen={showListsModal}
          onClose={() => setShowListsModal(false)}
          taskId={taskId}
        />
      )}

      {/* ── Action sheet : Collaborateurs ── */}
      <MobileCollaboratorsSheet
        open={showCollabSheet}
        onClose={() => setShowCollabSheet(false)}
        isTaskOwner={isTaskOwner}
        ownerId={ownerId}
        collaborators={collaborators}
        displayInfo={displayInfo}
        pendingShareIds={pendingShareIds}
        filteredFriends={filteredFriends}
        collabIdOf={collabIdOf}
        emailInput={emailInput}
        setEmailInput={setEmailInput}
        inputError={inputError}
        onAddEmail={handleAddEmail}
        onRemoveCollaborator={handleRemoveCollaborator}
        onToggleCollaborator={toggleCollaborator}
        taskId={taskId}
        onGenerateShareLink={onGenerateShareLink}
        renderAvatar={(name, avatar) => <MiniAvatar name={name} avatar={avatar} />}
      />

    </motion.div>
  );
};

export default TaskModalMobileBody;
