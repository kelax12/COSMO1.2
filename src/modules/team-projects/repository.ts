// ═══════════════════════════════════════════════════════════════════
// TEAM-PROJECTS MODULE - Repository Interface
// ═══════════════════════════════════════════════════════════════════

import type {
  TeamProject,
  CreateTeamProjectInput,
  UpdateTeamProjectInput,
  TeamTask,
  CreateTeamTaskInput,
  UpdateTeamTaskInput,
  TeamTaskFilters,
  TeamTaskComment,
  CreateTeamTaskCommentInput,
  TeamSubtask,
  CreateTeamSubtaskInput,
  UpdateTeamSubtaskInput,
  TeamTaskDependency,
  TeamTaskActivity,
  TeamTrashedTask,
  DraftProjectTask,
  TeamProjectDependency,
  TeamProjectTeam,
  TeamProjectHealthPoint,
  TeamProjectMember,
  TeamProjectRole,
  TeamProjectTaskStats,
  TeamMemberWorkload,
} from './types';
import type { CreateOptions } from '@/lib/restore-id';

/** Options de restauration d'un commentaire (« Annuler » uniquement, C-42). */
export interface RestoreCommentOptions extends CreateOptions {
  /** Horodatage d'origine : sans lui, le commentaire revient a la fin du fil. */
  restoreCreatedAt?: string;
}

export interface ITeamProjectsRepository {
  // Projets — getProjects retourne AUSSI les archivés (filtrage côté UI).
  getProjects(orgId: string): Promise<TeamProject[]>;
  createProject(orgId: string, input: CreateTeamProjectInput): Promise<TeamProject>;
  // Archiver = updateProject({ archived }) : un seul chemin, celui que l'UI
  // emprunte (menu de la carte projet, droit `project.delete`, trigger
  // `enforce_team_project_archive_scope`). Une méthode `archiveProject`
  // dédiée a coexisté sans consommateur jusqu'au (C-66).
  updateProject(projectId: string, input: UpdateTeamProjectInput): Promise<TeamProject>;
  /**
   * Projet + tâches en UNE transaction (mig. 153). Rend l'id du
   * projet. Sert aussi à dupliquer un projet et à partir d'un modèle.
   */
  createProjectWithTasks(
    orgId: string,
    input: CreateTeamProjectInput,
    tasks?: DraftProjectTask[],
  ): Promise<string>;

  // Dépendances entre projets (mig. 153) — `projectId` BLOQUÉ par `dependsOnId`.
  getProjectDependencies(orgId: string): Promise<TeamProjectDependency[]>;
  addProjectDependency(projectId: string, dependsOnId: string, orgId: string): Promise<void>;
  removeProjectDependency(projectId: string, dependsOnId: string): Promise<void>;

  // Équipes associées (mig. 164) — un projet mené par plusieurs équipes.
  // Associer ou retirer une équipe change QUI LIT le projet : `project.edit`.
  getProjectTeams(orgId: string): Promise<TeamProjectTeam[]>;
  addProjectTeam(orgId: string, projectId: string, teamId: string): Promise<void>;
  removeProjectTeam(projectId: string, teamId: string): Promise<void>;
  /**
   * Supprime DÉFINITIVEMENT un projet déjà archivé, ses tâches et jalons avec
   * lui (`purge_archived_team_project`, mig. 164). Refusé sur un projet actif.
   */
  purgeArchivedProject(projectId: string): Promise<void>;
  // Membres d'un projet et leur rôle (mig. 190) — toute l'organisation en UNE lecture.
  getProjectMembers(orgId: string): Promise<TeamProjectMember[]>;
  /** Ajoute la personne au projet, ou change son rôle. */
  setProjectMember(projectId: string, userId: string, role: TeamProjectRole): Promise<void>;
  removeProjectMember(projectId: string, userId: string): Promise<void>;

  // Chiffres comptés par le SERVEUR (mig. 191) — `today` : date locale 'YYYY-MM-DD'.
  getProjectTaskStats(orgId: string, today: string): Promise<TeamProjectTaskStats[]>;
  getMemberWorkload(orgId: string, today: string): Promise<TeamMemberWorkload[]>;

  // Tâches d'équipe
  getTasks(orgId: string, filters?: TeamTaskFilters): Promise<TeamTask[]>;
  createTask(orgId: string, input: CreateTeamTaskInput): Promise<TeamTask>;
  updateTask(taskId: string, input: UpdateTeamTaskInput): Promise<TeamTask>;
  /** Le validateur désigné peut-il décider sans autre droit (mig. 282) ? `false` : pas encore installé. */
  canDecideAsValidator(): Promise<boolean>;
  /** Valide (`done`) ou renvoie (`in_progress`) une tâche en revue dont JE suis le validateur. */
  decideTaskReview(taskId: string, accept: boolean): Promise<void>;
  /**
   * Met la tâche à la CORBEILLE (mig. 152), jamais un DELETE : commentaires,
   * sous-tâches, étiquettes, dépendances et historique restent attachés, et
   * reviennent intacts avec `restoreTask`. Purge définitive à 30 jours.
   */
  deleteTask(taskId: string): Promise<void>;
  /** Sort une tâche de la corbeille, à l'identique (M4). */
  restoreTask(taskId: string): Promise<void>;
  /** Les tâches que l'appelant peut restaurer, les plus récentes d'abord. */
  getTrash(orgId: string): Promise<TeamTrashedTask[]>;
  /** Suppression DÉFINITIVE depuis la corbeille — admin seulement (mig. 193). */
  purgeTask(taskId: string): Promise<void>;

  // Commentaires (mig. 082) — journal immuable, delete auteur only.
  getComments(taskId: string): Promise<TeamTaskComment[]>;
  /**
   * `options` n'est renseigne que par un « Annuler » (C-42). Il porte DEUX
   * champs, et le second est propre a ce cas : un fil de commentaires est
   * ordonne par `createdAt`, donc restaurer sans l'horodatage remettrait le
   * commentaire A LA FIN du fil, apres des reponses qu'il precedait. La
   * conversation serait rendue incomprehensible par le geste cense la reparer.
   *
   * ❌ Les deux passent par ce SECOND argument, jamais par le payload : celui-ci
   *    vient d'un etat de composant (raison complete dans `src/lib/restore-id.ts`).
   * ⚠️ `author_id` reste pose par le SERVEUR depuis la session, comme a la
   *    creation : restaurer ne doit jamais permettre d'ecrire au nom d'un autre.
   */
  addComment(
    input: CreateTeamTaskCommentInput,
    options?: RestoreCommentOptions,
  ): Promise<TeamTaskComment>;
  deleteComment(commentId: string): Promise<void>;

  // Sous-tâches (mig. 092)
  getSubtasks(taskId: string): Promise<TeamSubtask[]>;
  createSubtask(input: CreateTeamSubtaskInput): Promise<TeamSubtask>;
  updateSubtask(subtaskId: string, input: UpdateTeamSubtaskInput): Promise<TeamSubtask>;
  deleteSubtask(subtaskId: string): Promise<void>;

  /**
   * Points de santé d'un projet (mig. 274), du plus récent au plus ancien.
   * `null` : historique indisponible, ce qui n'est pas « aucun point ».
   */
  getProjectHealthPoints(projectId: string): Promise<TeamProjectHealthPoint[] | null>;

  // Historique (mig. 094) : lecture seule, la table est append-only, écrite par trigger.
  /** Journal d'UNE tâche, onglet Historique de la fiche (100 dernières entrées). */
  getTaskActivity(taskId: string): Promise<TeamTaskActivity[]>;
  /**
   * Journal de TOUTE l'organisation depuis `since` (ISO) — revue hebdomadaire
   * (#26). Borné côté serveur : la revue lit deux semaines, pas l'historique.
   */
  getOrgActivity(orgId: string, since: string): Promise<TeamTaskActivity[]>;

  // Dépendances entre tâches (mig. 108) — « bloque / bloqué par ».
  /**
   * Toutes les arêtes accessibles de l'org, en UNE requête : le chemin
   * critique se calcule sur un projet entier, en charger une par tâche
   * multiplierait les allers-retours par le nombre de cartes affichées.
   *
   * (Ce contrat était partagé avec `getTaskLabels`, retiré.)
   */
  getTaskDependencies(orgId: string): Promise<TeamTaskDependency[]>;
  /** `taskId` devient bloquée par `dependsOnId`. */
  addTaskDependency(taskId: string, dependsOnId: string, orgId: string): Promise<void>;
  removeTaskDependency(taskId: string, dependsOnId: string): Promise<void>;
}
