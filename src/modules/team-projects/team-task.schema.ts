// Schémas zod — garde UX côté client (messages FR). Pas la frontière de
// sécurité (RLS + triggers + whitelist mapToDb).
import { z } from 'zod';
import type { TeamProjectHealth, TeamProjectStatus, TeamTaskStatus } from './types';

// `z.enum` veut un tableau littéral ; ce Record garantit à la COMPILATION que
// la liste couvre exactement les valeurs de `TeamTaskStatus` (types.ts) — ni
// oubli ni surplus. C'est cette dérive-là, invisible en TypeScript normal
// (`status?: TeamTaskStatus` existait bien sur `UpdateTeamTaskInput`), qui
// laissait `status` être silencieusement stripé par zod avant d'atteindre le
// repository : le kanban en mode Statut changeait de colonne au drop, puis
// revenait à sa place après le refetch, la mutation n'ayant écrit qu'un objet
// vidé de son seul champ utile.
const TEAM_TASK_STATUS_EXHAUSTIVE: Record<TeamTaskStatus, true> = {
  todo: true,
  in_progress: true,
  review: true,
  blocked: true,
  done: true,
};
const TEAM_TASK_STATUSES = Object.keys(TEAM_TASK_STATUS_EXHAUSTIVE) as [TeamTaskStatus, ...TeamTaskStatus[]];

const TEAM_PROJECT_STATUS_EXHAUSTIVE: Record<TeamProjectStatus, true> = {
  planned: true,
  active: true,
  on_hold: true,
  done: true,
};
const TEAM_PROJECT_STATUSES = Object.keys(TEAM_PROJECT_STATUS_EXHAUSTIVE) as [TeamProjectStatus, ...TeamProjectStatus[]];

// Santé (mig. 190) : même garantie d'exhaustivité que les statuts.
const TEAM_PROJECT_HEALTH_EXHAUSTIVE: Record<TeamProjectHealth, true> = {
  on_track: true,
  at_risk: true,
  off_track: true,
};
const TEAM_PROJECT_HEALTHS = Object.keys(TEAM_PROJECT_HEALTH_EXHAUSTIVE) as [TeamProjectHealth, ...TeamProjectHealth[]];

// Champs du projet riche (mig. 153). ⚠️ Même piège que `teamId` : un champ
// absent d'ici est STRIPPÉ par zod avant le repository, sans erreur.
const richProjectFields = {
  description: z.string().max(5000, 'validation.teamProject.descriptionTooLong').nullable().optional(),
  ownerId: z.string().nullable().optional(),
  status: z.enum(TEAM_PROJECT_STATUSES).optional(),
  startDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
};

export const createTeamProjectSchema = z.object({
  name: z.string().trim().min(1, 'validation.teamProject.nameRequired').max(120, 'validation.teamProject.nameTooLong'),
  color: z.string().optional(),
  // Sans ce champ, zod STRIPPAIT teamId → projet toujours créé sans équipe (bug #9).
  teamId: z.string().nullable().optional(),
  // Même piège (cf. commentaire ci-dessus) : sans lui, zod stripperait
  // categoryId → un projet créé avec une catégorie choisie l'aurait perdue.
  categoryId: z.string().nullable().optional(),
  ...richProjectFields,
  isTemplate: z.boolean().optional(),
  // Contenu d'un modèle : forme vérifiée par le type, taille par la base.
  templatePayload: z.any().optional(),
});

export const updateTeamProjectSchema = z.object({
  name: z.string().trim().min(1, 'validation.teamProject.nameRequired').max(120, 'validation.teamProject.nameTooLong').optional(),
  color: z.string().max(30).optional(),
  teamId: z.string().nullable().optional(),
  categoryId: z.string().nullable().optional(),
  archived: z.boolean().optional(),
  ...richProjectFields,
  // Santé déclarée (mig. 190) — absente d'ici, zod la stripperait.
  health: z.enum(TEAM_PROJECT_HEALTHS).nullable().optional(),
  healthNote: z.string().max(1000, 'validation.teamProject.healthNoteTooLong').nullable().optional(),
});

export const createTeamTaskSchema = z.object({
  projectId: z.string().min(1, 'validation.teamProject.projectRequired'),
  name: z.string().trim().min(1, 'validation.teamProject.taskNameRequired').max(500, 'validation.teamProject.taskNameTooLong'),
  description: z.string().max(5000, 'validation.teamProject.descriptionTooLong').optional(),
  priority: z.coerce.number().int().min(1).max(5, 'validation.teamProject.priorityRange').optional(),
  deadline: z.string().optional(),
  startDate: z.string().optional(),
  estimatedTime: z.coerce.number().min(0, 'validation.teamProject.durationNegative').max(100000).optional(),
  assigneeIds: z.array(z.string()).max(20, 'validation.teamProject.tooManyAssignees').optional(),
  status: z.enum(TEAM_TASK_STATUSES).optional(),
  categoryId: z.string().nullable().optional(),
  // Validateur (mig. 233), absent d'ici, zod le stripperait.
  validatorId: z.string().nullable().optional(),
});

export const updateTeamTaskSchema = createTeamTaskSchema.omit({ assigneeIds: true }).partial().extend({
  // Écart d'assignés (mig. 299), jamais la liste.
  assignees: z.object({
    add: z.array(z.string()).max(20, 'validation.teamProject.tooManyAssignees'),
    remove: z.array(z.string()),
  }).optional(),
  completed: z.boolean().optional(),
  // `null` retire la durée ; sans `nullable`, la coercition en ferait 0.
  estimatedTime: z.coerce.number().min(0, 'validation.teamProject.durationNegative').max(100000).nullable().optional(),
  // Statut propre au projet (mig. 197), absent d'ici, zod le stripperait.
  customStatusId: z.string().nullable().optional(),
  // État déclaré (mig. 204), même raison.
  health: z.enum(TEAM_PROJECT_HEALTHS).nullable().optional(),
});
