import { Suspense, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X, AlertCircle, CheckCircle2, ChevronRight, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import TeamLinks from '@/components/team-attachments/TeamLinks';
import type { OrgMember } from '@/modules/organizations';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { formatDuration } from './team-projects.helpers';
import { TeamTaskDescription, TeamTaskTitle } from './TeamTaskHeading';
import TeamTaskProperties, { TeamTaskProjectProperty } from './TeamTaskProperties';
import TeamTaskBlockedNote from './TeamTaskBlockedNote';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import PreCreateCommentComposer from './PreCreateCommentComposer';
import { OrgCreateBoundary } from './org-create.context';
import { useIsWide, useTeamTaskEditor, type TeamTaskModalProps } from './team-task-modal.hooks';
import { useAuth } from '@/modules/auth/AuthContext';
import { useT } from '@/i18n/useT';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import type { Translator } from '@/i18n/useT';

// Tout ce qui n'est pas au premier regard est chargé à part (cliquet de poids
// de la fiche, `check:bundle`). « … » déclare ses catalogues (`TAB_GATE_HOSTS`).
const TeamTaskMenu = lazyWithRetry(() => import('./TeamTaskMenu'), ['org', 'overlays']);
const TeamTaskReviewActions = lazyWithRetry(() => import('./TeamTaskReviewActions'), ['org', 'orgAdmin', 'overlays']);
const TeamSubtasksSection = lazyWithRetry(() => import('./TeamSubtasksSection'));
const TeamTaskMoreDetails = lazyWithRetry(() => import('./TeamTaskMoreDetails'));
const TeamTaskHistoryPanel = lazyWithRetry(() => import('./TeamTaskHistoryPanel'));
// Le brouillon « Créer et commenter » part au MONTAGE de la section, qui attend
// simplement son module.
const TaskCommentsSection = lazyWithRetry(() => import('./TaskCommentsSection'));

/** Bouton « Plus de détails », avec ce qu'il cache de déjà rempli. */
function MoreDetailsDisclosure({ summary, children }: { summary: string; children: ReactNode }) {
  const { t } = useT('org');
  const [open, setOpen] = useState(false);
  // Monté au premier dépliage, puis gardé : un brouillon ne se perd pas en repliant.
  const [mounted, setMounted] = useState(false);
  return (
    <div data-guide-id="task-detail-dependencies">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => { setOpen(!open); setMounted(true); }}
        className="-ml-2 flex min-h-11 max-w-full items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-[rgb(var(--color-text-primary))] transition-colors hover:bg-[rgb(var(--color-hover))] md:min-h-9"
      >
        <ChevronRight size={16} aria-hidden="true" className={`shrink-0 transition-transform ${open ? 'rotate-90' : ''}`} />
        {t('popups.task.moreDetails')}
        {!open && summary && <span className="truncate text-label font-normal text-[rgb(var(--color-text-muted))]">{summary}</span>}
      </button>
      {mounted && <div hidden={!open}><Suspense fallback={null}>{children}</Suspense></div>}
    </div>
  );
}

/** « Enregistré » (seulement quand rien n'attend) et l'historique, dépliable sur place. */
function TeamTaskRecord({ task, saved, members, projects }: { task: TeamTask; saved: boolean; members: OrgMember[]; projects: TeamProject[] }) {
  const { t } = useT('org');
  const [open, setOpen] = useState(false);
  return (
    <div className="border-t border-[rgb(var(--color-border))] pt-3 text-label text-[rgb(var(--color-text-muted))]">
      {saved && <p>{t('popups.task.saved')}</p>}
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-ml-2 inline-flex min-h-11 items-center rounded-lg px-2 hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))] md:min-h-8">
        {t('popups.task.seeHistory')}
      </button>
      {open && <div className="pt-2"><Suspense fallback={null}><TeamTaskHistoryPanel taskId={task.id} members={members} projects={projects} /></Suspense></div>}
    </div>
  );
}

/** Décision du validateur. Masquée dès qu'une saisie attend : décider ferme la fiche. */
function TeamTaskReviewSlot({ task, me, hasChanges, ...rest }: { orgId: string; task?: TeamTask; me?: string; hasChanges: boolean; onDone: () => void }) {
  if (task?.status !== 'review' || task.validatorId !== me || hasChanges) return null;
  return <Suspense fallback={null}><TeamTaskReviewActions task={task} {...rest} /></Suspense>;
}

/** Lecture seule (droit manquant) et erreur de validation, en tête du panneau. */
function TeamTaskNotices({ editReason, error }: { editReason?: string; error: string | null }) {
  return (
    <>
      {editReason && (
        <p className="mb-4 p-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-hover))] text-xs text-[rgb(var(--color-text-secondary))]" role="note">
          {editReason}
        </p>
      )}
      {error && (
        <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg" role="alert">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-300 text-sm">
            <AlertCircle size={16} aria-hidden="true" />
            <span className="font-medium">{error}</span>
          </div>
        </div>
      )}
    </>
  );
}

/** Nom accessible de la fiche. */
function teamTaskModalLabel(t: Translator<'org'>['t'], isCreating: boolean, task: TeamTask | undefined) {
  return isCreating ? t('taskModal.newAria') : t('taskModal.editAria', { name: task?.name ?? '' });
}

/**
 * Commentaires : ceux de la tâche dès qu'elle existe ; avant, le compositeur
 * « Créer et commenter » (création EXPLICITE, le bouton le dit).
 */
function TeamTaskComments({ liveTask, members, pendingCommentDraft, onAutoSubmitted, onCreateAndComment, pending, canSubmit }: {
  liveTask: TeamTask | null;
  members: OrgMember[];
  pendingCommentDraft: string | null;
  onAutoSubmitted: () => void;
  onCreateAndComment: (body: string) => void;
  pending: boolean;
  canSubmit: boolean;
}) {
  const { user } = useAuth();
  return liveTask ? (
    <Suspense fallback={null}>
      <TaskCommentsSection
        taskId={liveTask.id}
        members={members}
        currentUserId={user?.id}
        autoSubmitDraft={pendingCommentDraft}
        onAutoSubmitted={onAutoSubmitted}
      />
    </Suspense>
  ) : (
    <PreCreateCommentComposer onSubmit={onCreateAndComment} pending={pending} canSubmit={canSubmit} />
  );
}

/** Barre du haut : le projet, « … » et la croix (à gauche sur téléphone). */
function TeamTaskModalHeader({ isWide, project, created, menu, pending, onClose }: {
  isWide: boolean;
  project: ReactNode;
  created: boolean;
  menu: ReactNode;
  pending: boolean;
  onClose: () => void;
}) {
  const { t } = useT('org');
  const cross = (
    <button
      type="button"
      onClick={onClose}
      disabled={pending}
      aria-label={t('taskModal.closeForm')}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))] disabled:opacity-50"
    >
      <X size={20} aria-hidden="true" />
    </button>
  );
  return (
    <div className="flex shrink-0 items-start gap-1 px-2 pt-2 md:pl-6 md:pr-3 md:pt-3">
      {!isWide && cross}
      <div className="min-w-0 flex-1">{isWide && project}</div>
      {created && (
        <span className="inline-flex min-h-11 shrink-0 items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400" role="status">
          <CheckCircle2 size={14} aria-hidden="true" /> {t('popups.task.created')}
        </span>
      )}
      {menu}
      {isWide && cross}
    </div>
  );
}

/** Pied : présent seulement quand il y a quelque chose à créer ou à enregistrer. */
function TeamTaskModalFooter({ pending, created, creating, saveDisabled, onClose, onSave }: {
  pending: boolean;
  created: boolean;
  creating: boolean;
  saveDisabled: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const { t } = useT('org');
  const busy = creating ? t('taskModal.creating') : t('taskModal.saving');
  const idle = creating ? t('taskModal.create') : t('taskModal.save');
  return (
    <div
      className="flex shrink-0 items-center gap-2 border-t border-[rgb(var(--color-border))] px-4 pt-3 md:px-6"
      style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 0.75rem)' }}
    >
      <p role="status" className="min-w-0 flex-1 truncate text-label text-[rgb(var(--color-text-muted))]">
        {!creating && t('taskModal.unsaved')}
      </p>
      {/* La tâche créée par « Créer et commenter » existe : il n'y a plus
          rien à annuler, et le bouton ne doit pas prétendre le contraire. */}
      <Button type="button" variant="ghost" size="lg" onClick={onClose} disabled={pending} className="min-h-11">
        {created ? t('common.close') : t('common.cancel')}
      </Button>
      <Button
        type="button"
        size="lg"
        onClick={onSave}
        disabled={saveDisabled}
        className="min-h-11 !border-0 bg-[rgb(var(--color-accent-solid))] !text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))] disabled:!opacity-40"
      >
        {pending && <Loader2 size={16} className="animate-spin" data-icon="inline-start" />}
        {pending ? busy : idle}
      </Button>
    </div>
  );
}

/** Sous le titre : description, blocage, étapes, liens, « Plus de détails », commentaires. */
function TeamTaskContent({ editor, members, canEditDependencies, onOpenTask }: {
  editor: ReturnType<typeof useTeamTaskEditor>;
  members: OrgMember[];
  canEditDependencies: boolean;
  onOpenTask: (task: TeamTask) => void;
}) {
  const { t } = useT('org');
  const { form, set, orgId, liveTask, readOnly } = editor;
  const comments = (
    <TeamTaskComments
      liveTask={liveTask}
      members={members}
      pendingCommentDraft={editor.pendingCommentDraft}
      onAutoSubmitted={() => editor.setPendingCommentDraft(null)}
      onCreateAndComment={editor.createAndComment}
      pending={editor.pending}
      canSubmit={!!form.name.trim() && !!form.projectId}
    />
  );
  const summary = [
    formatDuration(Number(form.estimatedTime)),
    form.validatorId ? t('taskModal.validation.required') : '',
  ].filter(Boolean).join(', ');

  return (
    <>
      <TeamTaskDescription value={form.description} onChange={set.description} readOnly={readOnly} />
      {liveTask && (
        <>
          <TeamTaskBlockedNote task={liveTask} onOpen={onOpenTask} />
          <section data-guide-id="task-detail-subtasks" className="empty:hidden">
            <Suspense fallback={null}><TeamSubtasksSection taskId={liveTask.id} readOnly={readOnly} /></Suspense>
          </section>
          <div className="-mx-2 empty:hidden"><TeamLinks orgId={orgId} projectId={liveTask.projectId} taskId={liveTask.id} /></div>
        </>
      )}
      <MoreDetailsDisclosure summary={summary}>
        <TeamTaskMoreDetails
          orgId={orgId}
          members={members}
          me={editor.me}
          liveTask={liveTask}
          form={form}
          set={set}
          listIds={editor.listIds}
          onListIdsChange={editor.setListIds}
          draft={editor.draft}
          onDraftChange={editor.patchDraft}
          canEditDependencies={canEditDependencies}
          disclosure={editor.disclosure}
          readOnly={readOnly}
        >
          {!liveTask && comments}
        </TeamTaskMoreDetails>
      </MoreDetailsDisclosure>
      {liveTask && comments}
    </>
  );
}

/**
 * Fiche de tâche d'équipe : une seule page. À gauche ce qu'on lit (titre,
 * description, étapes, liens, commentaires), à droite ce qui la règle (statut,
 * responsable, échéance, priorité, catégorie), le rare dans « Plus de détails ».
 *
 *   • les CHAMPS sont un brouillon, écrit par « Sauvegarder » ; étapes, liens,
 *     dépendances, commentaires et suivi s'écrivent tout de suite ;
 *   • pas de création SILENCIEUSE au premier commentaire : le bouton dit
 *     « Créer et commenter », puis « Annuler » devient « Fermer » ;
 *   • la tâche attendue s'ouvre PAR-DESSUS : le brouillon de celle-ci reste.
 */
const TeamTaskModal = (props: TeamTaskModalProps) => {
  const { task, isCreating = false, projects, members, onUpdate, onDelete, onClose, canEditDependencies = false } = props;
  const { t } = useT('org');
  const isWide = useIsWide();
  const [awaited, setAwaited] = useState<TeamTask | null>(null);
  const editor = useTeamTaskEditor(props);
  const {
    form, set, me, orgId, liveTask, created, creating, existingTask, editReason, deleteReason, readOnly,
    hasChanges, canSave, pending, error, disclosure, setOpen, handleSave,
  } = editor;

  // C-53 : piège de focus, Échap, restitution au déclencheur. Échap replie
  // d'abord ce qui est déplié, puis suit la même règle que le voile : pas de
  // fermeture pendant l'enregistrement.
  const { ref: modalA11yRef, dialogProps: modalA11yProps } = useModalA11y<HTMLDivElement>({
    open: true,
    onClose: () => {
      if (disclosure.open) setOpen(null);
      else if (!pending) onClose();
    },
    label: teamTaskModalLabel(t, isCreating, task),
  });

  const project = (
    <TeamTaskProjectProperty
      projects={projects}
      projectId={form.projectId}
      onChange={editor.pickProject}
      onProjectCreated={editor.canCreateProject ? set.projectId : undefined}
      disclosure={disclosure}
      readOnly={readOnly}
    />
  );
  const record = liveTask && (
    <TeamTaskRecord task={liveTask} saved={!hasChanges && !pending && !readOnly} members={members} projects={projects} />
  );
  // `OrgCreateBoundary` : le formulaire de projet s'ouvre aussi quand ce modal
  // vient de la page Tâches personnelle, hors de /entreprise.
  return createPortal(
    <OrgCreateBoundary orgId={orgId}>
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 backdrop-blur-sm md:p-4"
        onClick={pending ? undefined : onClose}
      >
        <div
          className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[rgb(var(--color-surface))] pt-[env(safe-area-inset-top)] md:h-[min(720px,88vh)] md:max-w-[840px] md:rounded-2xl md:pt-0 md:shadow-2xl"
          onClick={(e) => e.stopPropagation()}
          ref={modalA11yRef}
          {...modalA11yProps}
        >
          <TeamTaskModalHeader
            isWide={isWide}
            project={project}
            created={created}
            menu={existingTask && (
              <Suspense fallback={<span className="h-11 w-11 shrink-0" />}>
                <TeamTaskMenu
                  orgId={orgId}
                  task={existingTask}
                  open={disclosure.open === 'menu'}
                  onOpenChange={(open) => setOpen(open ? 'menu' : null)}
                  onDelete={onDelete ? () => { onDelete(existingTask); onClose(); } : undefined}
                  deleteReason={deleteReason}
                />
              </Suspense>
            )}
            pending={pending}
            onClose={onClose}
          />

          {/* Ordre du DOM = ordre de lecture sur téléphone : titre, propriétés, reste. */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain md:grid md:grid-cols-[minmax(0,1fr)_272px] md:grid-rows-[auto_1fr]">
            <div className="px-4 pt-2 md:px-6">
              <TeamTaskNotices editReason={editReason} error={error} />
              <TeamTaskReviewSlot orgId={orgId} task={task} me={me} hasChanges={hasChanges} onDone={onClose} />
              <TeamTaskTitle
                name={form.name}
                onNameChange={editor.rename}
                completion={creating ? undefined : editor.completion}
                readOnly={readOnly}
                autoFocus={creating}
                onSubmit={editor.submit}
              />
              {!isWide && project}
            </div>

            <div className="mt-3 px-4 md:col-start-2 md:row-span-2 md:row-start-1 md:mt-2 md:border-l md:border-t md:border-[rgb(var(--color-border))] md:bg-[rgb(var(--color-background))] md:px-5 md:rounded-tl-2xl">
              <div className="md:sticky md:top-0 md:space-y-4 md:py-4">
                <TeamTaskProperties
                  orgId={orgId}
                  members={members}
                  assignableMembers={editor.assignableMembers}
                  form={form}
                  set={set}
                  disclosure={disclosure}
                  readOnly={readOnly}
                />
                {isWide && record}
              </div>
            </div>

            <div className="space-y-6 px-4 pb-6 pt-4 md:col-start-1 md:px-6">
              <TeamTaskContent editor={editor} members={members} canEditDependencies={canEditDependencies} onOpenTask={setAwaited} />
              {!isWide && record}
            </div>
          </div>

          {hasChanges && !readOnly && (
            <TeamTaskModalFooter
              pending={pending}
              created={created}
              creating={creating}
              saveDisabled={!canSave}
              onClose={onClose}
              onSave={() => void handleSave()}
            />
          )}
        </div>
      </div>
      {/* Frère du voile, pas son enfant : un clic dedans remonterait jusqu'à lui et fermerait tout. */}
      {awaited && (
        <TeamTaskModal
          task={awaited}
          projects={projects}
          members={members}
          onUpdate={onUpdate}
          onDelete={onDelete}
          canEditDependencies={canEditDependencies}
          onClose={() => setAwaited(null)}
        />
      )}
    </OrgCreateBoundary>,
    document.body,
  );
};

export default TeamTaskModal;
