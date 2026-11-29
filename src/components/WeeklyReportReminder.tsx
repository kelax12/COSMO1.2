// Rappel du dimanche : « Ton rapport de la semaine est prêt » (partage hebdo).
// Notification dans l'app, une fois par semaine au plus, le dimanche, pour un
// utilisateur connecté. Elle ne publie rien : le partage reste opt-in sur la page.
// Monté une fois dans App.tsx ; catalogue `common` (eager) pour ne pas tirer
// le namespace de la page dans le chunk d'entrée.
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/modules/auth/AuthContext';
import { useT } from '@/i18n/useT';
import { toast } from '@/lib/toast';
import { safeGetItem, safeSetItem } from '@/lib/safe-json';
import { shouldShowWeeklyReminder, weeklyReminderKey, WEEKLY_REMINDER_STORAGE_KEY } from './weekly-report-reminder';

const WeeklyReportReminder = () => {
  const { isAuthenticated, isLoading } = useAuth();
  const { t } = useT('common');
  const navigate = useNavigate();

  useEffect(() => {
    if (isLoading || !isAuthenticated) return;
    const now = new Date();
    if (!shouldShowWeeklyReminder(now, safeGetItem(WEEKLY_REMINDER_STORAGE_KEY))) return;
    safeSetItem(WEEKLY_REMINDER_STORAGE_KEY, weeklyReminderKey(now));
    toast.info(t('weeklyReminder.title'), {
      duration: 10000,
      action: { label: t('weeklyReminder.action'), onClick: () => navigate('/weekly-report') },
    });
  }, [isAuthenticated, isLoading, navigate, t]);

  return null;
};

export default WeeklyReportReminder;
