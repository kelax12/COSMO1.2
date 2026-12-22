// TEAM-PROJECTS · Santé d'un projet en démo : miroir des triggers des mig. 190
// et 274. Chaque point est daté et consigné, sauf l'écriture rejouée.
import { makeApiError } from '@/lib/normalizeApiError';
import { readJsonArray, writeJsonOrThrow } from '@/lib/safe-json';
import { seedText } from '@/lib/seed-i18n';
import { DEMO_USER_ID, TEAM_PROJECT_HEALTH_POINTS_STORAGE_KEY } from './constants';
import { DEMO_HEALTH_POINTS } from './local.seed';
import type { TeamProject, TeamProjectHealthPoint, UpdateTeamProjectInput } from './types';

/** Même fenêtre que `record_team_project_health`. */
const REPLAY_MS = 30_000;

const seedPoints = (): TeamProjectHealthPoint[] =>
  DEMO_HEALTH_POINTS.map(({ id, projectId, health, authorId, createdAt }) => ({ id, projectId, health, authorId, createdAt }));

const read = (): TeamProjectHealthPoint[] =>
  readJsonArray<TeamProjectHealthPoint>(TEAM_PROJECT_HEALTH_POINTS_STORAGE_KEY) ?? seedPoints();

export function getProjectHealthPoints(projectId: string): TeamProjectHealthPoint[] {
  return read()
    .filter((p) => p.projectId === projectId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Jeu de démo : la santé d'un projet est son dernier point, écrit une seule fois. */
export function withSeedHealth(projects: TeamProject[]): TeamProject[] {
  return projects.map((project) => {
    const last = DEMO_HEALTH_POINTS
      .filter((p) => p.projectId === project.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    return last
      ? { ...project, health: last.health, healthNote: last.note && seedText(last.note), healthUpdatedAt: last.createdAt, healthUpdatedBy: last.authorId }
      : project;
  });
}

/** Applique la santé et la note à `project`, puis consigne le point. */
export function applyHealth(project: TeamProject, input: UpdateTeamProjectInput): void {
  if (input.health === undefined && input.healthNote === undefined) return;
  const health = input.health !== undefined ? input.health : project.health ?? null;
  const note = input.healthNote !== undefined ? input.healthNote || null : project.healthNote ?? null;
  if (note && note.length > 1000) throw makeApiError('invalid_input');
  const changed = health !== (project.health ?? null) || note !== (project.healthNote ?? null);
  if (!changed && !health) return;
  const now = new Date().toISOString();
  project.health = health;
  project.healthNote = note;
  project.healthUpdatedAt = now;
  project.healthUpdatedBy = DEMO_USER_ID;
  if (!health) return;
  const last = getProjectHealthPoints(project.id)[0];
  if (last?.health === health && last.authorId === DEMO_USER_ID && Date.parse(now) - Date.parse(last.createdAt) < REPLAY_MS) return;
  writeJsonOrThrow(TEAM_PROJECT_HEALTH_POINTS_STORAGE_KEY, [
    ...read(),
    { id: crypto.randomUUID(), projectId: project.id, health, authorId: DEMO_USER_ID, createdAt: now },
  ]);
}

/** Cascade de la suppression définitive d'un projet. */
export function purgeProjectHealth(projectId: string): void {
  writeJsonOrThrow(TEAM_PROJECT_HEALTH_POINTS_STORAGE_KEY, read().filter((p) => p.projectId !== projectId));
}
