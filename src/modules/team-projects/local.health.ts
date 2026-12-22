// TEAM-PROJECTS · Santé d'un projet en démo : miroir du trigger de la mig. 190,
// qui date chaque changement de la santé ou de la note.
import { makeApiError } from '@/lib/normalizeApiError';
import { seedText } from '@/lib/seed-i18n';
import { DEMO_USER_ID } from './constants';
import { DEMO_PROJECT_HEALTH } from './local.seed';
import type { TeamProject, UpdateTeamProjectInput } from './types';

export function withSeedHealth(projects: TeamProject[]): TeamProject[] {
  return projects.map((project) => {
    const seed = DEMO_PROJECT_HEALTH[project.id];
    return seed
      ? { ...project, health: seed.health, healthNote: seed.note ? seedText(seed.note) : null, healthUpdatedAt: seed.at, healthUpdatedBy: seed.by }
      : project;
  });
}

export function applyHealth(project: TeamProject, input: UpdateTeamProjectInput): void {
  const health = input.health !== undefined ? input.health : project.health ?? null;
  const note = input.healthNote !== undefined ? input.healthNote || null : project.healthNote ?? null;
  if (note && note.length > 1000) throw makeApiError('invalid_input');
  if (health === (project.health ?? null) && note === (project.healthNote ?? null)) return;
  project.health = health;
  project.healthNote = note;
  project.healthUpdatedAt = new Date().toISOString();
  project.healthUpdatedBy = DEMO_USER_ID;
}
