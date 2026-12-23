// ═══════════════════════════════════════════════════════════════════
// PROFILE MODULE - Public API (profil social, mig. 270)
// ═══════════════════════════════════════════════════════════════════
// `LocalStorageProfileRepository` n'est PAS ré-exporté : il n'arrive que par
// `import()`, depuis le factory (src/modules/CLAUDE.md § Forme d'un module).

export type {
  Profile,
  ProfileHabit,
  ProfileKeyResult,
  ProfileLookup,
  ProfileOKR,
  ProfilePreferences,
  ProfileTask,
  ProfileWeeklyStats,
  ProfileWorkTime,
  ProfileItemKind,
  ProfileReportReason,
  SetItemVisibilityInput,
  UpdateMyProfileInput,
  Visibility,
} from './types';

export { profileKeys, WORK_TIME_DAYS } from './constants';
export type { IProfileRepository } from './repository';

export {
  useProfile,
  useLoadMyProfile,
  useUsernameSuggestion,
  useUpdateMyProfile,
  useSetProfilePreferences,
  useSetItemVisibility,
  useSendFriendRequestByUsername,
  useReportProfile,
} from './hooks';

export {
  USERNAME_RE,
  normalizeUsername,
  isReservedUsername,
  usernameProblem,
  usernameFromName,
  type UsernameProblem,
} from './username';

export { workTimeLevel, workTimeWindow } from './work-time';
