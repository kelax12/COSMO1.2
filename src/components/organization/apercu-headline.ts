import { formatDate } from '@/i18n/format';
import { useT } from '@/i18n/useT';

/** « 4 choses à décider » et la date du jour. Rien d'affirmé tant que ça charge. */
export const useDecisionsHeadline = (count: number, isLoading: boolean) => {
  const { t, tp } = useT('orgAdmin');
  const day = formatDate(new Date(), { weekday: 'long', day: 'numeric', month: 'long' });
  return {
    headline: isLoading ? t('decisions.title') : count === 0 ? t('decisions.empty') : tp('decisions.headline', count),
    today: day.charAt(0).toLocaleUpperCase() + day.slice(1),
  };
};
