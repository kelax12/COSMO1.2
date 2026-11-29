export const weeklyShareKeys = {
  all: ['weekly-share'] as const,
  mine: () => [...weeklyShareKeys.all, 'mine'] as const,
  public: (token: string) => [...weeklyShareKeys.all, 'public', token] as const,
};

/** Démo : la ligne `weekly_shares` de l'utilisateur démo. */
export const WEEKLY_SHARE_STORAGE_KEY = 'cosmo_weekly_share';

export const WEEKLY_SHARE_BUCKET = 'weekly-share';
export const MAX_DISPLAY_NAME = 60;
export const MAX_HABITS = 10;
export const MAX_OKRS = 4;
