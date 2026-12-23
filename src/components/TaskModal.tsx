import React, { Suspense, useState } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/i18n/useT';
import ColorSettingsModal from './ColorSettingsModal';

// Corps mobile full-screen extrait (cf. task-modal/TaskModalMobileBody.tsx).
import TaskModalMobileBody from './task-modal/TaskModalMobileBody';
// Corps desktop (wizard 2 étapes) extrait (cf. task-modal/TaskModalDesktopBody.tsx).
import TaskModalDesktopBody from './task-modal/TaskModalDesktopBody';
// Feuille de confirmation de suppression extraite (cf. task-modal/DeleteTaskConfirm.tsx).
import DeleteTaskConfirm from './task-modal/DeleteTaskConfirm';
import ConfirmDiscardDialog from './ConfirmDiscardDialog';
// Helper d'identité des collaborateurs (cf. task-modal/collaborators.ts).
import { collabIdOf } from './task-modal/collaborators';
// Toute la logique (état, effets, handlers) vit dans le hook contrôleur.
import { useTaskModal, type TaskModalProps } from './task-modal/useTaskModal';

// Création sur grand écran : chargée à part (poids du chunk de la fiche).
const CreateTaskSheet = lazyWithRetry(() => import('./task-modal/CreateTaskSheet'));

// ─────────────────────────────────────────────────────────────────────────────

const TaskModal: React.FC<TaskModalProps> = (props) => {
  const { t } = useT('tasks');
  const { isOpen, showCollaborators = false } = props;
  const {
    task, isCreating, onGenerateShareLink,
    formData, setFormData, handleInputChange,
    errors, setErrors, okrFields, hasChanges, setHasChanges, step, setStep,
    categories, createCategoryMutation,
    lists, selectedListIds, setSelectedListIds, createListMutation, listColorOptions,
    collaborators, pendingInvitesLocal, emailInput, setEmailInput, inputError, setInputError,
    friends, filteredFriends, sentRequests, displayInfo,
    handleAddEmail, handleRemoveCollaborator, toggleCollaborator,
    cancelFriendRequestMutation,
    isTaskOwner, pendingShareIds,
    validateForm, isFormValid, isStep1Valid, missingStep1Fields,
    dRegister, dTrigger, dClear, dInvalid, collaboratorRef,
    handleSave, handleDelete, confirmDelete, handleClose,
    showDeleteConfirm, setShowDeleteConfirm,
    showDiscardConfirm, setShowDiscardConfirm, confirmDiscardClose,
    showDescription, setShowDescription,
    showCategoryModal, setShowCategoryModal,
    isLoading, isMobile,
  } = useTaskModal(props);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const creationSheet = isCreating && !showCollaborators && !isMobile;

  const desktopProps = {
      formData,
      setFormData,
      handleInputChange,
      errors,
      setErrors,
      okrFields,
      hasChanges,
      setHasChanges,
      step,
      setStep,
      dRegister,
      dTrigger,
      dClear,
      dInvalid,
      collaboratorRef,
      validateForm,
      isStep1Valid,
      isFormValid,
      missingStep1Fields,
      categories,
      createCategoryMutation,
      listColorOptions,
      lists,
      selectedListIds,
      setSelectedListIds,
      createListMutation,
      isLoading,
      isCreating,
      collaboratorsOnly: showCollaborators,
      handleClose,
      handleSave,
      handleDelete,
      isTaskOwner,
      task,
      showDescription,
      setShowDescription,
      onGenerateShareLink,
      collaborators,
      displayInfo,
      pendingShareIds,
      handleRemoveCollaborator,
      emailInput,
      setEmailInput,
      inputError,
      setInputError,
      handleAddEmail,
      filteredFriends,
      collabIdOf,
      toggleCollaborator,
      sentRequests,
      pendingInvitesLocal,
      friends,
      cancelFriendRequestMutation,
  };

  return (
    <>
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (open) return;
      // Échap replie d'abord la ligne dépliée.
      if (openRow) setOpenRow(null);
      else handleClose();
    }}>
      <DialogContent
        showCloseButton={false}
        variant={isMobile ? 'bottom-sheet' : 'default'}
        // Point 17 : cible de la carte qui s'agrandit (cf. src/lib/view-nav.ts).
        data-task-hero={isMobile ? '' : undefined}
        className={`p-0 border-0 bg-transparent shadow-none top-auto bottom-0 left-0 translate-x-0 translate-y-0 max-w-none w-full h-[94dvh] max-h-[94dvh] sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 sm:bottom-auto ${creationSheet ? 'sm:max-w-[840px]' : 'sm:max-w-xl'} sm:h-auto sm:max-h-[calc(100vh-2rem)] lg:max-h-[85vh] overflow-visible sm:overflow-hidden flex flex-col`}
      >
        <DialogTitle className="sr-only">
          {isCreating ? t('modal.createTitle') : t('modal.editTitle')}
        </DialogTitle>
        {isMobile ? (
          <TaskModalMobileBody
            formData={formData}
            handleInputChange={handleInputChange}
            onSubtasksChange={(subtasks) => setFormData(prev => ({ ...prev, subtasks }))}
            showDescription={showDescription}
            setShowDescription={setShowDescription}
            categories={categories}
            lists={lists}
            selectedListIds={selectedListIds}
            listColorOptions={listColorOptions}
            collaborators={collaborators}
            pendingInvitesLocal={pendingInvitesLocal}
            emailInput={emailInput}
            setEmailInput={setEmailInput}
            inputError={inputError}
            friends={friends}
            filteredFriends={filteredFriends}
            sentRequests={sentRequests}
            collabIdOf={collabIdOf}
            displayInfo={displayInfo}
            handleAddEmail={handleAddEmail}
            handleRemoveCollaborator={handleRemoveCollaborator}
            toggleCollaborator={toggleCollaborator}
            createCategoryMutation={createCategoryMutation}
            handleSave={handleSave}
            handleClose={handleClose}
            handleDelete={handleDelete}
            isCreating={isCreating}
            isLoading={isLoading}
            isFormValid={isFormValid}
            taskId={task?.id}
            autoOpenCollaborators={showCollaborators}
            isTaskOwner={isTaskOwner}
            ownerId={task?.userId}
            pendingShareIds={pendingShareIds}
            onGenerateShareLink={onGenerateShareLink}
          />
        ) : creationSheet ? (
          <Suspense fallback={null}>
            <CreateTaskSheet {...desktopProps} openRow={openRow} setOpenRow={setOpenRow} />
          </Suspense>
        ) : (
          <TaskModalDesktopBody {...desktopProps} />
        )} {/* end desktop else */}

        <DeleteTaskConfirm
          isOpen={showDeleteConfirm}
          onCancel={() => setShowDeleteConfirm(false)}
          onConfirm={confirmDelete}
          isLoading={isLoading}
          isTaskOwner={isTaskOwner}
        />

        <ConfirmDiscardDialog
          isOpen={showDiscardConfirm}
          onCancel={() => setShowDiscardConfirm(false)}
          onConfirm={confirmDiscardClose}
        />

            <ColorSettingsModal
              isOpen={showCategoryModal}
              onClose={() => setShowCategoryModal(false)}
              isNested={true}
            />
          </DialogContent>
        </Dialog>
    </>
    );
  };

export default TaskModal;
