/** État, droits et enregistrement de la fiche de tâche d'équipe (`TeamTaskModal`). */
import { useEffect, useState } from 'react';
import { useMarkTaskNotificationsRead, type OrgMember } from '@/modules/organizations';
import { useAuth } from '@/modules/auth/AuthContext';
import { useApplyTeamTaskDraft } from '@/modules/team-projects';
import type {
  CreateTeamTaskInput,
  TeamProject,
  TeamTask,
  TeamTaskStatus,
  UpdateTeamTaskInput,
} from '@/modules/team-projects';
import { useTeamLists, useSetTaskTeamLists } from '@/modules/team-lists';
import { useT } from '@/i18n/useT';
import { usePermissionHints } from './permission-hints';
import { buildTeamTaskCommon, initialTeamTaskForm, sameSet, teamTaskHasChanges, type TeamTaskFormValues } from './team-task-form.helpers';
import type { TaskPropertyDisclosure } from './TeamTaskProperties';
import type { TeamTaskDraft } from './TeamTaskMoreDetails';

export interface TeamTaskModalProps {
  /** Tâche à éditer — absente en création. */
  task?: TeamTask;
  isCreating?: boolean;
  projects: TeamProject[];
  members: OrgMember[];
  /** Projet présélectionné en création. */
  defaultProjectId?: string;
  /** Assignés présélectionnés en création (ex. colonne kanban). */
  defaultAssigneeIds?: string[];
  /** Statut présélectionné en création (colonne du kanban par statut). */
  defaultStatus?: TeamTaskStatus;
  /** Listes présélectionnées en création (la liste qui filtre l'onglet, mig. 203). */
  defaultListIds?: string[];
  /**
   * N'ouvre PAS sur le premier projet : le « + » d'une colonne de kanban
   * n'a aucun projet en contexte, et y déposer la tâche en silence la
   * rangeait au mauvais endroit (audit Projets).
   */
  requireProjectChoice?: boolean;
  onCreate?: (input: CreateTeamTaskInput) => Promise<TeamTask>;
  onUpdate?: (taskId: string, input: UpdateTeamTaskInput) => Promise<unknown>;
  onDelete?: (task: TeamTask) => void;
  onClose: () => void;
  /**
   * Droit `task.editAny` (mig. 229) : conditionne l'édition du graphe de dépendances.
   * Défaut `false` : un appelant qui l'oublie masque un bouton plutôt que
   * d'exposer une action qui renverrait 403.
   */
  canEditDependencies?: boolean;
}

/**
 * Deux colonnes dès 768 px, une seule en dessous. Sert à ce qui change de PLACE
 * dans l'ordre de lecture (projet, historique, croix) : jamais à dupliquer un
 * champ, un brouillon se perdrait en changeant de largeur.
 */
export function useIsWide() {
  const [isWide, setIsWide] = useState(
    () => typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches,
  );
  useEffect(() => {
    const mql = window.matchMedia('(min-width: 768px)');
    const onChange = () => setIsWide(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);
  return isWide;
}

/**
 * Listes de la tâche (mig. 203) : lues une fois les listes chargées, puis
 * n'écrire que la différence avec ce que la tâche porte déjà.
 */
function useTaskTeamListsDraft(orgId: string, task: TeamTask | undefined, defaultListIds: string[] | undefined) {
  const { data: teamLists } = useTeamLists(orgId);
  const setTaskLists = useSetTaskTeamLists(orgId);
  const [listIds, setListIds] = useState<string[]>(() => (task ? [] : defaultListIds ?? []));
  const [baseListIds, setBaseListIds] = useState<string[] | null>(task ? null : []);
  useEffect(() => {
    if (baseListIds === null && task && teamLists) {
      const ids = teamLists.filter((l) => l.taskIds.includes(task.id)).map((l) => l.id);
      setBaseListIds(ids);
      setListIds(ids);
    }
  }, [teamLists, baseListIds, task]);
  const syncLists = (taskId: string) =>
    sameSet(listIds, baseListIds ?? []) ? Promise.resolve()
      : setTaskLists.mutateAsync({ taskId, before: baseListIds ?? [], after: listIds }).catch(() => undefined);
  return { listIds, setListIds, baseListIds, setBaseListIds, syncLists };
}

/**
 * Droits sur la fiche. L'orgId ne vient jamais d'un prop dédié : tous les
 * projets listés ici partagent déjà celui de la tâche (édition) ou de la liste
 * de l'appelant. Une tâche existante qu'on ne peut pas modifier s'ouvre en
 * LECTURE : les valeurs se lisent, sans bouton, et une phrase dit pourquoi, au
 * lieu d'un refus serveur.
 */
function useTeamTaskAccess(task: TeamTask | undefined, isCreating: boolean, projects: TeamProject[]) {
  const orgId = task?.orgId ?? projects[0]?.orgId ?? '';
  const { can, canAssign, taskEditReason, taskDeleteReason } = usePermissionHints(orgId);
  // La tâche ouverte en édition (absente en création).
  const existingTask = !isCreating && task ? task : undefined;
  const editReason = existingTask ? taskEditReason(existingTask) : undefined;
  const deleteReason = existingTask ? taskDeleteReason(existingTask) : undefined;
  return { orgId, can, canAssign, existingTask, editReason, deleteReason };
}

/** État du formulaire : un champ, un setter. */
function useTeamTaskFormState(initial: TeamTaskFormValues) {
  const [status, setStatus] = useState<TeamTaskStatus>(initial.status);
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [priority, setPriority] = useState<number | null>(initial.priority);
  const [deadline, setDeadline] = useState(initial.deadline);
  // Le champ « Début » n'est plus saisi dans la modale : on conserve la valeur
  // existante, ramenée à l'échéance si celle-ci passe avant (CHECK mig. 153).
  const { startDate } = initial;
  const [estimatedTime, setEstimatedTime] = useState(initial.estimatedTime);
  const [projectId, setProjectId] = useState(initial.projectId);
  // Catégorie (mig. 111) : pré-remplie par celle du projet quand on en choisit
  // un, toujours modifiable ensuite.
  const [categoryId, setCategoryId] = useState<string | null>(initial.categoryId);
  const [assigneeIds, setAssigneeIds] = useState<string[]>(initial.assigneeIds);
  const [validatorId, setValidatorId] = useState<string | null>(initial.validatorId);
  const form: TeamTaskFormValues = { status, name, description, priority, deadline, startDate, estimatedTime, projectId, categoryId, assigneeIds, validatorId };
  const set = {
    status: setStatus, name: setName, description: setDescription, priority: setPriority,
    deadline: setDeadline, estimatedTime: setEstimatedTime, projectId: setProjectId,
    categoryId: setCategoryId, assigneeIds: setAssigneeIds, validatorId: setValidatorId,
  };
  return { form, set };
}

/** Une seule partie dépliée à la fois (propriété, ou menu « … »). */
function useDisclosure() {
  const [open, setOpen] = useState<string | null>(null);
  const disclosure: TaskPropertyDisclosure = { open, toggle: (id) => setOpen((current) => (current === id ? null : id)) };
  return { disclosure, setOpen };
}

/**
 * Terminer depuis le rond : un changement de statut comme un autre, enregistré
 * avec le reste. Rouvrir rend le statut d'avant, ou « À faire » si la tâche
 * était déjà terminée à l'ouverture.
 */
function useCompletion(status: TeamTaskStatus, onStatus: (s: TeamTaskStatus) => void) {
  const [before, setBefore] = useState<TeamTaskStatus>(status === 'done' ? 'todo' : status);
  const done = status === 'done';
  const onToggle = () => {
    if (!done) setBefore(status);
    onStatus(done ? before : 'done');
  };
  return { done, onToggle };
}

/**
 * Enregistrer et « Créer et commenter ». Une création applique ensuite le
 * brouillon (sous-tâches, dépendances) et les listes ; un échec est déjà
 * notifié par le hook de mutation (toast), la fiche reste ouverte.
 */
function useTeamTaskSubmit(o: {
  form: TeamTaskFormValues;
  creating: boolean;
  liveTask: TeamTask | null;
  onCreate?: (input: CreateTeamTaskInput) => Promise<TeamTask>;
  onUpdate?: (taskId: string, input: UpdateTeamTaskInput) => Promise<unknown>;
  onClose: () => void;
  syncLists: (taskId: string) => Promise<unknown>;
  applyDraft: (taskId: string) => Promise<void>;
  onInvalid: () => void;
  onCreatedForComment: (created: TeamTask) => void;
}) {
  const { t } = useT('org');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingCommentDraft, setPendingCommentDraft] = useState<string | null>(null);
  const { form, creating, liveTask } = o;
  const { projectId } = form;

  const validate = (): boolean => {
    if (!form.name.trim()) { setError(t('taskModal.nameRequired')); o.onInvalid(); return false; }
    if (!projectId) { setError(t('taskModal.projectRequired')); o.onInvalid(); return false; }
    return true;
  };

  /** Crée la tâche puis applique le brouillon. Renvoie la tâche, ou null (erreur déjà dite). */
  const createWithDraft = async (): Promise<TeamTask | null> => {
    const created = await o.onCreate?.({ projectId, ...buildTeamTaskCommon(form) });
    if (!created) return null;
    await o.applyDraft(created.id);
    await o.syncLists(created.id);
    return created;
  };

  const handleSave = async () => {
    if (pending || !validate()) return;
    setPending(true);
    setError(null);
    try {
      if (creating) {
        await createWithDraft();
      } else if (liveTask) {
        await o.onUpdate?.(liveTask.id, { projectId, ...buildTeamTaskCommon(form) });
        await o.syncLists(liveTask.id);
      }
      o.onClose();
    } catch {
      setPending(false); // l'erreur est déjà notifiée par le hook (toast)
    }
  };

  // « Créer et commenter » : création EXPLICITE (le bouton le dit), puis le
  // commentaire part dès que `TaskCommentsSection` monte avec le vrai id.
  const createAndComment = (body: string) => {
    if (pending || !validate()) return;
    setError(null);
    setPending(true);
    setPendingCommentDraft(body);
    void createWithDraft()
      .then((created) => {
        if (!created) { setPendingCommentDraft(null); return; }
        o.onCreatedForComment(created);
      })
      .catch(() => setPendingCommentDraft(null))
      .finally(() => setPending(false));
  };

  return { pending, error, setError, pendingCommentDraft, setPendingCommentDraft, handleSave, createAndComment };
}

/**
 * Ouvrir une tâche EXISTANTE fait disparaître son badge « commentaires non
 * lus » (mig. 109), pas une tâche en cours de création.
 */
function useMarkTaskReadOnOpen(orgId: string, task: TeamTask | undefined) {
  const markTaskNotificationsRead = useMarkTaskNotificationsRead(orgId);
  useEffect(() => {
    if (task) markTaskNotificationsRead.mutate(task.id);
    /* eslint-disable-next-line react-hooks/exhaustive-deps --
    `markTaskNotificationsRead` est une mutation React Query recreee a
       chaque rendu : la mettre en dependance relancerait l ecriture en boucle.
       Seule l identite de la tache decide qu il faut marquer lu, et elle y est. */
  }, [task?.id]);
}

/** Enregistrer : un nom, un changement (ou une création), le droit, et rien en vol. */
function canSaveTeamTask(o: { pending: boolean; name: string; hasChanges: boolean; creating: boolean; editReason?: string }) {
  return !(o.pending || !o.name.trim() || (!o.hasChanges && !o.creating) || !!o.editReason);
}

const EMPTY_DRAFT: TeamTaskDraft = { subtasks: [], blockedBy: [], blocks: [] };

/** Tout ce que la fiche sait faire : saisie, droits, brouillons et enregistrement. */
export function useTeamTaskEditor({
  task, isCreating = false, projects, members,
  defaultProjectId, defaultAssigneeIds, defaultStatus, defaultListIds, requireProjectChoice = false,
  onCreate, onUpdate, onClose,
}: TeamTaskModalProps) {
  // Valeurs d'ouverture : cf. `initialTeamTaskForm` (pas de priorité
  // présélectionnée, catégorie du projet d'ouverture en création).
  const [initial] = useState(() => initialTeamTaskForm({ task, projects, defaultProjectId, defaultAssigneeIds, defaultStatus, requireProjectChoice }));
  const { form, set } = useTeamTaskFormState(initial);
  const { name, projectId, assigneeIds } = form;
  const { user } = useAuth();
  const me = user?.id;
  const { disclosure, setOpen } = useDisclosure();
  const completion = useCompletion(form.status, set.status);

  // Tâche créée EXPLICITEMENT par « Créer et commenter ». Une fois posée,
  // la fiche bascule en édition de CETTE tâche.
  const [draftTask, setDraftTask] = useState<TeamTask | null>(null);
  const liveTask = task ?? draftTask;
  const creating = isCreating && !liveTask;

  // Éléments qui ont besoin de l'id de la tâche (appliqués après création).
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  const { orgId, can, canAssign, existingTask, editReason, deleteReason } = useTeamTaskAccess(task, isCreating, projects);
  const readOnly = !!editReason;
  const applyDraft = useApplyTeamTaskDraft(orgId);
  const { listIds, setListIds, baseListIds, setBaseListIds, syncLists } = useTaskTeamListsDraft(orgId, task, defaultListIds);

  useMarkTaskReadOnOpen(orgId, task);

  const hasChanges = creating || (!!liveTask && teamTaskHasChanges(form, liveTask, { listIds, baseListIds }));

  // Portée d'assignation (mig. 115) : on ne propose que les membres à portée,
  // en gardant ceux DÉJÀ assignés, le serveur ne contrôle que les ajouts.
  const assignableMembers = members.filter(
    (m) => canAssign(m.userId) || assigneeIds.includes(m.userId),
  );

  const {
    pending, error, setError, pendingCommentDraft, setPendingCommentDraft, handleSave, createAndComment,
  } = useTeamTaskSubmit({
    form, creating, liveTask, onCreate, onUpdate, onClose, syncLists,
    applyDraft: (taskId) => {
      if (draft.subtasks.length + draft.blockedBy.length + draft.blocks.length === 0) return Promise.resolve();
      // La tâche existe : un échec partiel est dit par le hook, il n'annule rien.
      return applyDraft.mutateAsync({ taskId, draft: { subtasks: draft.subtasks, blockedByIds: draft.blockedBy, blocksIds: draft.blocks } })
        .then(() => undefined, () => undefined);
    },
    onInvalid: () => { if (name.trim()) setOpen('project'); },
    onCreatedForComment: (created) => {
      setDraftTask(created);
      setBaseListIds(listIds);
      setDraft(EMPTY_DRAFT);
      // Ce que la création a complété (priorité par défaut, espaces ôtés) :
      // sans quoi la fiche se croirait modifiée.
      set.name(created.name);
      set.description(created.description ?? '');
      set.priority(created.priority);
    },
  });
  const canSave = canSaveTeamTask({ pending, name, hasChanges, creating, editReason });

  const rename = (value: string) => {
    set.name(value);
    setError(null);
  };
  const pickProject = (id: string) => {
    set.projectId(id);
    setError(null);
    // Une dépendance ne relie que des tâches du même projet.
    setDraft((d) => ({ ...d, blockedBy: [], blocks: [] }));
    const projectCategory = projects.find((p) => p.id === id)?.categoryId;
    if (projectCategory) set.categoryId(projectCategory);
  };
  const submit = () => {
    if (creating || canSave) void handleSave();
  };

  return {
    form, set, me, orgId, liveTask, creating, existingTask, editReason, deleteReason, readOnly,
    created: !!draftTask, canCreateProject: can['project.create'], assignableMembers,
    hasChanges, canSave, pending, error, disclosure, setOpen, completion,
    listIds, setListIds, draft, patchDraft: (patch: Partial<TeamTaskDraft>) => setDraft((d) => ({ ...d, ...patch })),
    pendingCommentDraft, setPendingCommentDraft, handleSave, createAndComment, rename, pickProject, submit,
  };
}
