// Règle pure du rappel du dimanche (testée à part).
import { format } from 'date-fns';

export const WEEKLY_REMINDER_STORAGE_KEY = 'cosmo_weekly_share_reminder';

/** Clé de la semaine du rappel : le dimanche concerné, en date locale. */
export function weeklyReminderKey(now: Date): string {
  return format(now, 'yyyy-MM-dd');
}

/** Vrai le dimanche, si le rappel de ce dimanche n'a pas déjà été montré. */
export function shouldShowWeeklyReminder(now: Date, lastShown: string | null): boolean {
  return now.getDay() === 0 && lastShown !== weeklyReminderKey(now);
}
