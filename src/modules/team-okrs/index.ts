// ═══════════════════════════════════════════════════════════════════
// TEAM-OKRS MODULE - Public API
// ═══════════════════════════════════════════════════════════════════

export type {
  TeamOKR,
  TeamOKRAudience,
  TrashedTeamOKR,
  TeamKeyResult,
  CreateTeamOKRInput,
  CreateTeamKRInput,
  UpdateTeamOKRInput,
  EditTeamOKRInput,
  UpdateTeamKRInput,
  SyncTeamKRInput,
} from './types';

export { teamOkrKeys, TEAM_OKRS_STORAGE_KEY } from './constants';

// ─── Validation ──────────────────────────────────────────────────────
// Les schémas ne sont PLUS réexportés ici : ils importent zod, et un barrel qui
// les porte rattache zod à tout fichier l'important pour une autre raison. Ils
// se chargent à la demande via `@/lib/validation/lazy` (cf. son en-tête).

export type { ITeamOKRsRepository } from './repository';
// Dépôt de démo NON réexporté : le baril est importé par le shell,
// la réexportation ramenait le dépôt dans le chunk d'ENTRÉE alors que la fabrique
// le charge à la demande (`src/lib/demo-repositories.ts`).
export { SupabaseTeamOKRsRepository } from './supabase.repository';

export {
  useTeamOKRs,
  useTeamOKRsAcrossOrgs,
  useCreateTeamOKR,
  useEditTeamOKR,
  useSetTeamOKRHealth,
  useDeleteTeamOKR,
  useTeamOKRTrash,
  useRestoreTeamOKR,
  usePurgeTeamOKR,
  useUpdateTeamKR,
} from './hooks';

// Exécution (mig. 160) : projets reliés à un KR, points d'étape.
export type {
  KRProjectLink,
  KRCheckin,
  PostKRCheckinInput,
  ProjectHealth,
} from './execution.types';
export {
  useKRProjects,
  useSetKRProjects,
  usePostKRCheckin,
} from './execution.hooks';
