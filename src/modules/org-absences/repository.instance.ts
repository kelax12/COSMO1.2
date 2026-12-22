// ORG-ABSENCES : sélection du dépôt (démo / Supabase). Hors de
// `repository.factory.ts`, qui est dans le chunk d'entrée payé par la landing
// (même choix que `org-config`).
import { defineRepository, lazy } from '@/lib/define-repository';
import type { IOrgAbsencesRepository } from './repository';

export const getOrgAbsencesRepository = defineRepository<IOrgAbsencesRepository>(
  lazy(() => import('./local.repository').then((m) => new m.LocalStorageOrgAbsencesRepository())),
  lazy(() => import('./supabase.repository').then((m) => new m.SupabaseOrgAbsencesRepository())),
);
