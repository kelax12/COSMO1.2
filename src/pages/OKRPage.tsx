import React, { Suspense, useState, useEffect, useRef } from 'react';
import { PageHeading } from '@/components/ui/typography';
import { BackButton, MobileHeader, TouchTarget } from '@/components/mobile';
import { Plus, CheckCircle2, Search } from 'lucide-react';
import { getColorHex } from '@/lib/category-colors';
import { motion } from 'framer-motion';
import { useLocation } from 'react-router';
import { useOkrs, useCreateOkr, useUpdateOkr, useDeleteOkr, useRestoreOkrWithJournal, useUpdateKeyResult, KeyResult } from '@/modules/okrs';
import { useKRCompletions, useLoadOkrJournal } from '@/modules/kr-completions';
import { showUndoToast } from '@/lib/undo-toast';
import { useCategories } from '@/modules/categories';
import PageErrorState from '@/components/PageErrorState';
import ColorSettingsModal from '@/components/ColorSettingsModal';
import { toast } from '@/lib/toast';
import PageTutorial from '@/components/tutorial/PageTutorial';
import { useTutorial } from '@/components/tutorial/useTutorial';
import { okrTutorialStepsDesktop } from '@/tutorials/okr.desktop';
import { okrTutorialStepsMobile } from '@/tutorials/okr.mobile';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { getProgress, okrEdit, shouldReopenOnDeadlineExtension, type Objective } from './okr/okr-page-logic';
import MobileObjectives from './okr/MobileObjectives';
import MobileOKRFilters from './okr/MobileOKRFilters';
import { OKRListSkeleton } from '@/components/skeletons';
import { DeleteObjectiveConfirm, OKRModalSheet } from './okr/lazy-dialogs';
import OKRFilterBar from './okr/OKRFilterBar';
import { okrView, useOKRFilters } from './okr/useOKRFilters';
import OKREmptyState from './okr/OKREmptyState';
import KeyResultModals from './okr/KeyResultModals';
import { useT } from '@/i18n/useT';
import { useDeadlineReview } from './okr/useDeadlineReview';
import { useImportOkrEnAttente } from './okr/useImportOkrEnAttente';
import { lazyWithRetry } from '@/lib/lazy-with-retry';

// OKR d'entreprise dont je porte un KR : section chargée à la demande (cf. ProOKRBlock).
const ProOKRBlock = lazyWithRetry(() => import('./okr/ProOKRBlock'), ['okr', 'org']);
// Vue ordinateur : la liste et le détail. Le téléphone a sa page (`MobileObjectives`).
const OKRBoard = lazyWithRetry(() => import('./okr/OKRBoard'), ['okr']);
// Deux modales qui ne s'ouvrent que sur un geste ou une échéance atteinte :
// hors du chunk de la page (cliquet `check:bundle`).
const OKRDeadlineReviewModal = lazyWithRetry(() => import('@/components/OKRDeadlineReviewModal'));
const CompletedOKRsModal = lazyWithRetry(() => import('@/components/CompletedOKRsModal'));

const OKRPage: React.FC = () => {
  const { t } = useT('okr');
  const { t: tCommon } = useT('common');
  const isMobile = useIsMobile();
  const [featuredId, setFeaturedId] = useState<string | null>(null);
  const tutorial = useTutorial(isMobile ? 'okr_mobile' : 'okr_desktop', 600, !isMobile);
  const tutorialSteps = isMobile ? okrTutorialStepsMobile : okrTutorialStepsDesktop;
  const location = useLocation();
  // Le check-in hebdo peut aussi être ouvert manuellement (bouton), en plus de
  // l'auto-déclenchement lundi/mardi depuis le Dashboard.
  const { data: objectives = [], isLoading: isLoadingOkrs, isError: isOkrsError, error: okrsError, refetch: refetchOkrs } = useOkrs();
  const createOkrMutation = useCreateOkr();
  useImportOkrEnAttente();
  const updateOkrMutation = useUpdateOkr();
  const deleteOkrMutation = useDeleteOkr();
  // « Annuler » d'une suppression : rend l'objectif ET son journal (C-01).
  const restoreOkrMutation = useRestoreOkrWithJournal();
  // Lu pour pouvoir CAPTURER le journal avant une suppression.
  const { data: allCompletions = [] } = useKRCompletions();
  const loadOkrJournal = useLoadOkrJournal();
  const updateKeyResultMutation = useUpdateKeyResult();
  const { data: categories = [] } = useCategories();
  // Popup de gestion des catégories : créer, renommer, recolorer, supprimer
  // (le filtre n'est plus qu'un menu déroulant, `OKRFilterBar`).
  const [showCategoryManage, setShowCategoryManage] = useState(false);
  const [showAddTaskModal, setShowAddTaskModal] = useState(false);
  const [showAddEventModal, setShowAddEventModal] = useState(false);
  const [selectedKeyResultForModal, setSelectedKeyResultForModal] = useState<{kr: KeyResult;obj: Objective;} | null>(null);
  const [editingObjective, setEditingObjective] = useState<Objective | null>(null);
  const [showAddObjective, setShowAddObjective] = useState(false);
  const [deletingObjective, setDeletingObjective] = useState<string | null>(null);
  // Objectif ouvert à droite, sur ordinateur (`null` = aucun, seule la liste s'affiche).
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // « OKR terminés » : cible de l'animation du popup d'échéance.
  const [showCompletedModal, setShowCompletedModal] = useState(false);
  const [searching, setSearching] = useState(false);
  const finishedButtonRef = useRef<HTMLButtonElement>(null);

  const updateKeyResult = (objectiveId: string, keyResultId: string, newValue: number, step?: number) => {
    const obj = objectives.find((o) => o.id === objectiveId);
    const kr = obj?.keyResults.find((k) => k.id === keyResultId);
    if (kr) {
      updateKeyResultMutation.mutate({
        okrId: objectiveId,
        keyResultId: keyResultId,
        updates: {
          currentValue: newValue,
          completed: newValue >= kr.targetValue,
          step,
        }
      });
    }
  };
  const deleteObjective = async (objectiveId: string) => {
    const snapshot = objectives.find(o => o.id === objectiveId);
    // C-01 — le journal se capture AVANT le `delete` : `kr_completions`
    // cascade depuis `okrs` ET `key_results`. Sans cette capture, « Annuler »
    // laissait au graphique « KR réalisés » un trou DÉFINITIF, alors que la personne
    // venait justement de dire qu'elle ne voulait PAS supprimer. Relu entier
    // (PER-01 : `allCompletions` n'a que la fenêtre), repli sur elle si échec.
    const journalSnapshot = await loadOkrJournal(objectiveId).catch(() => allCompletions.filter(c => c.okrId === objectiveId));
    deleteOkrMutation.mutate(objectiveId);
    setDeletingObjective(null);
    if (snapshot) {
      // L'OKR, ses KR et les tâches qui les référencent (`task.krId`) revivent
      // sous leurs identifiants d'origine (R-08), et le journal est rejoué.
      showUndoToast(t('page.okrDeleted'), () => restoreOkrMutation.mutate({ okr: snapshot, completions: journalSnapshot }));
    }
  };

  const handleEditObjective = (id: string) => {
    const objective = objectives.find(obj => obj.id === id);
    if (objective) {
      setEditingObjective(objective);
      setShowAddObjective(true);
    }
  };

  const handleModalSubmit = async (data: Omit<Objective, 'id'>, isEditing: boolean) => {
    if (isEditing && editingObjective) {
      // Un OKR complété parce qu'il était en retard doit redevenir « en
      // cours » dès qu'on repousse sa deadline dans le futur — sinon il
      // reste coincé dans « OKR terminés » (OKRModalSheet reconduit
      // `completed` tel quel, aucune case à cocher pour le décompléter).
      const reopened = shouldReopenOnDeadlineExtension(editingObjective, data.endDate);
      const edit = okrEdit(editingObjective, data, reopened ? { completed: false } : {});
      if (Object.keys(edit.updates).length > 0) await updateOkrMutation.mutateAsync(edit);
    } else {
      const created = await createOkrMutation.mutateAsync({
        title: data.title,
        description: data.description,
        category: data.category,
        progress: data.progress || 0,
        completed: data.completed || false,
        keyResults: data.keyResults,
        startDate: data.startDate,
        endDate: data.endDate,
      });
      setSelectedId(created.id);
    }
  };

  const handleModalClose = () => {
    setShowAddObjective(false);
    setEditingObjective(null);
  };

  const filters = useOKRFilters(objectives, categories);

  const getCategoryById = (id: string) => categories.find((cat: { id: string }) => cat.id === id);

  // Résout une couleur : accepte un hex (#3B82F6) ou un nom ('blue')
  const resolveColor = (color: string) => (color.startsWith('#') ? color : getColorHex(color));

  useEffect(() => {
    const state = location.state as {selectedOKRId?: string; openCreate?: boolean;};
    if (state?.selectedOKRId) {
      handleEditObjective(state.selectedOKRId);
      window.history.replaceState({}, document.title);
    }
    // Ouverture directe du modal de création depuis la palette ⌘K (#19).
    if (state?.openCreate) {
      setShowAddObjective(true);
      window.history.replaceState({}, document.title);
    }
    // Déclenché par la navigation (location) ; handleEditObjective omis à dessein.
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `handleEditObjective` omis : l effet ne doit se rejouer que sur une
       NAVIGATION. L etat de navigation est consomme puis efface
       (`replaceState`) dans la foulee, donc il ne peut pas etre relu perime. */
  }, [location]);

  // La revue d'échéance est un geste complet (repérer, proposer, clore) : elle
  // vit dans son propre module. La page garde la MUTATION, le hook n'écrit
  // rien lui-même (`src/pages/okr/useDeadlineReview.ts`, extrait).
  const deadlineReview = useDeadlineReview(objectives, (updated) => {
    updateOkrMutation.mutate(okrEdit(objectives.find((o) => o.id === updated.id) ?? updated, updated, { completed: true }));
    toast.success(t('page.okrValidated'));
  });

  const completedCount = objectives.filter(o => o.completed).length;

  const addKrAs = (openModal: (open: boolean) => void) => (kr: KeyResult, obj: Objective) => {
    setSelectedKeyResultForModal({ kr, obj });
    openModal(true);
  };
  const view = okrView({ isMobile, isPending: isLoadingOkrs, isError: isOkrsError, total: objectives.length, ...filters });
  // Téléphone : l'objectif en tête d'affiche, le premier tant qu'on n'en a pas choisi un autre.
  const featured = filters.visibleObjectives.find((o) => o.id === featuredId) ?? filters.visibleObjectives[0];
  const mobileList = isMobile && !!featured;
  const proOkrs = (
    <Suspense fallback={null}>
      {/* Sur téléphone ils suivent les objectifs perso : pas de titre « perso » à remettre dessous. */}
      <ProOKRBlock hidden={!filters.showPro} hasPersonal={!mobileList && filters.hasPersonal} query={filters.needle} />
    </Suspense>
  );

  // Les deux modales lazy se montent à leur PREMIÈRE ouverture, puis restent
  // montées : leur sortie animée (AnimatePresence) vit à l'intérieur.
  const [completedMounted, setCompletedMounted] = useState(false);
  if (showCompletedModal && !completedMounted) setCompletedMounted(true);
  const [reviewMounted, setReviewMounted] = useState(false);
  if (deadlineReview.okr && !reviewMounted) setReviewMounted(true);

  const createButton = (
    <motion.button
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      onClick={() => setShowAddObjective(true)}
      data-tutorial-id="okr-create-button"
      data-guide-id="perso-okr-new"
      className="flex items-center justify-center gap-2 min-w-11 min-h-11 px-4 py-2 rounded-lg font-semibold text-sm text-[rgb(var(--color-accent-solid-foreground))] shadow-sm bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] transition-all"
      aria-label={t('page.createObjective')}
    >
      <Plus size={18} />
      <span>{t('page.newObjective')}</span>
    </motion.button>
  );
  const filterProps = {
    query: filters.query,
    onQuery: filters.setQuery,
    categories,
    activeCategoryIds: filters.liveCategoryIds,
    setActiveCategoryIds: filters.setActiveCategoryIds,
    resolveColor,
    onManageCategories: () => setShowCategoryManage(true),
    scope: filters.scope,
    onScope: filters.setScope,
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      style={mobileList ? ({ '--gauge': `${getProgress(featured.keyResults)}%` } as React.CSSProperties) : undefined}
      className={`m-page ${mobileList ? 'm-gauge' : ''} min-h-full p-gutter pb-6 pt-2 md:min-h-[100dvh] md:p-8 md:px-4 max-w-7xl md:max-w-[calc(50%+40rem)] mx-auto`}>

      {/* « OKR terminés » vit DANS `actions` : posé à part, il ne suivait pas l'en-tête compacté. */}
      <MobileHeader
        leading={<BackButton />}
        title={t('page.titleShort')}
        actions={<>
          <TouchTarget
            // `flyTargetRef` (OKRDeadlineReviewModal, ligne plus bas) anime un
            // objectif complété JUSQU'À ce bouton : sur mobile c'est CELUI-CI
            // qui est visible, le bouton desktop est `hidden` (donc sans
            // position de layout — sa `getBoundingClientRect()` rendrait
            // 0,0,0,0). Un seul des deux reçoit la ref à la fois.
            ref={isMobile ? finishedButtonRef : undefined}
            onClick={() => setShowCompletedModal(true)}
            aria-label={t('page.seeCompleted')}
            className="relative text-[rgb(var(--color-text-primary))]"
          >
            <CheckCircle2 size={22} aria-hidden="true" />
            {completedCount > 0 && (
              <span
                className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-emerald-600 text-white text-caption font-bold flex items-center justify-center shadow-sm ring-2 ring-[rgb(var(--color-background))]"
                aria-hidden="true"
              >
                {completedCount}
              </span>
            )}
          </TouchTarget>
          <TouchTarget
            onClick={() => setSearching(true)}
            aria-label={t('filters.searchLabel')}
            className="-mr-2.5 text-[rgb(var(--color-text-primary))]"
          >
            <Search size={22} aria-hidden="true" />
          </TouchTarget>
        </>}
      />

      <div className="hidden md:flex mb-6 items-center justify-between gap-3">
        <div className="min-w-0">
          <PageHeading variant="standard" className="mb-2">
            {t('page.titleShort')}
          </PageHeading>
        </div>
        {!isMobile && createButton}
      </div>
      {isMobile
        ? <MobileOKRFilters {...filterProps} searching={searching} onCloseSearch={() => setSearching(false)} />
        : <OKRFilterBar {...filterProps} />}

      <ColorSettingsModal
        isOpen={showCategoryManage}
        onClose={() => setShowCategoryManage(false)}
      />

      {/* Téléphone sans objectif à mettre en tête (chargement, vide, erreur) : la feuille seule. */}
      <div className={isMobile && !mobileList ? 'm-sheet' : 'contents'}>
      {/* État d'erreur (#39) : sans lui, un échec réseau laissait la page
          vide — indistinguable de « vous n'avez aucun OKR ». */}
      {isOkrsError && objectives.length === 0 && (
        <PageErrorState subject={tCommon('pageError.subjectOkr')} error={okrsError as Error | null} onRetry={() => refetchOkrs()} />
      )}

      {isLoadingOkrs && objectives.length === 0 && <OKRListSkeleton count={4} />}

      {view.emptyState && (
        <OKREmptyState unfiltered={filters.unfiltered} onCreate={() => setShowAddObjective(true)} />
      )}

      {view.board ? (
        <Suspense fallback={<OKRListSkeleton count={2} />}>
          <OKRBoard
            objectives={filters.visibleObjectives}
            selectedId={selectedId}
            onSelect={setSelectedId}
            query={filters.needle}
            unfiltered={filters.unfiltered}
            showPro={filters.showPro}
            completedObjectives={filters.completedObjectives}
            onCreate={() => setShowAddObjective(true)}
            completedRef={finishedButtonRef}
            onEdit={handleEditObjective}
            onDelete={setDeletingObjective}
            onKrValue={updateKeyResult}
            onAddToAgenda={addKrAs(setShowAddEventModal)}
            onAddToTodo={addKrAs(setShowAddTaskModal)}
          />
        </Suspense>
      ) : mobileList ? (
        <MobileObjectives
          objectives={filters.visibleObjectives}
          categoryOf={getCategoryById}
          featuredId={featured.id}
          onFeature={setFeaturedId}
          onEdit={handleEditObjective}
          onDelete={setDeletingObjective}
          onKrTask={addKrAs(setShowAddTaskModal)}
          onKrEvent={addKrAs(setShowAddEventModal)}
          onKrValue={updateKeyResult}
        >
          {proOkrs}
        </MobileObjectives>
      ) : (
        // Jamais atteint sur ordinateur, où `OKRBoard` porte les objectifs perso.
        proOkrs
      )}
      </div>

      <OKRModalSheet
        isOpen={showAddObjective}
        onClose={handleModalClose}
        categories={categories}
        editingObjective={editingObjective}
        onSubmit={handleModalSubmit}
      />

        <DeleteObjectiveConfirm
          deletingObjective={deletingObjective}
          setDeletingObjective={setDeletingObjective}
          deleteObjective={deleteObjective}
        />

      <KeyResultModals
        selection={selectedKeyResultForModal}
        showTask={showAddTaskModal}
        onCloseTask={() => setShowAddTaskModal(false)}
        showEvent={showAddEventModal}
        onCloseEvent={() => setShowAddEventModal(false)}
      />

      {/* Tutoriel page OKR — variante adaptée au viewport */}
      <PageTutorial
        steps={tutorialSteps}
        isOpen={tutorial.isOpen}
        onClose={tutorial.close}
        accentColor="#22C55E"
      />

      {/* Check-in hebdo — accessible manuellement en mode démo (en prod il
          s'auto-déclenche lundi/mardi via le Dashboard) */}

      {/* Popup deadline atteinte : affiché à l'ouverture pour les OKR non
          complétés dont endDate <= aujourd'hui. Au validate, la carte s'anime
          vers le bouton « OKR terminés ». */}
      {reviewMounted && <Suspense fallback={null}><OKRDeadlineReviewModal
        okr={deadlineReview.okr}
        categories={categories}
        flyTargetRef={finishedButtonRef}
        onClose={deadlineReview.close}
        onValidate={deadlineReview.validate}
        resolveColor={resolveColor}
      /></Suspense>}

      {/* Liste des OKR terminés — ouverte par le bouton du header. Chaque
          item a un bouton "Modifier" qui referme cette modal et ouvre
          OKRModalSheet en mode édition. */}
      {completedMounted && <Suspense fallback={null}><CompletedOKRsModal
        isOpen={showCompletedModal}
        onClose={() => setShowCompletedModal(false)}
        okrs={objectives.filter(o => o.completed)}
        categories={categories}
        resolveColor={resolveColor}
        onEdit={handleEditObjective}
      /></Suspense>}
    </motion.div>);

};

export default OKRPage;
