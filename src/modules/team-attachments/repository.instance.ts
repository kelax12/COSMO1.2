// TEAM-ATTACHMENTS : sélection du dépôt (démo / Supabase). Hors de
// `repository.factory.ts`, qui est dans le chunk d'entrée (même choix que `org-absences`).
import { defineRepository, lazy } from '@/lib/define-repository';
import type { ITeamLinksRepository } from './repository';

export const getTeamLinksRepository = defineRepository<ITeamLinksRepository>(
  lazy(() => import('./local.repository').then((m) => new m.LocalStorageTeamLinksRepository())),
  lazy(() => import('./supabase.repository').then((m) => new m.SupabaseTeamLinksRepository())),
);
