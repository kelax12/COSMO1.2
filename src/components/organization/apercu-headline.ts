import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';

/** « 4 choses à décider » et la date du jour. Rien d'affirmé tant que ça charge, ni si une source manque. */
export const useDecisionsHeadline = ({ count, isLoading, isError }: { count: number; isLoading: boolean; isError: boolean }) => {
  const { t, tp } = useT('orgAdmin');
  const day = formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    headline: isLoading || isError ? t('decisions.title') : count === 0 ? t('decisions.empty') : tp('decisions.headline', count),
    today: day.charAt(0).toLocaleUpperCase() + day.slice(1),
  };
};
