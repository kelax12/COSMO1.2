import { Link } from 'react-router';
import { useT } from '@/i18n/useT';
import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';
import { orgSectionPath } from './deep-link.helpers';

/**
 * Les deux vues de l'entrée « Équipes » : les équipes et l'annuaire. Des LIENS,
 * pas des onglets : chaque vue a son adresse, le bouton précédent y revient.
 */
const OrgTeamsViews = ({ active }: { active: 'teams' | 'members' }) => {
  const { t } = useT('orgAdmin');
  const link = (id: 'teams' | 'members', label: string, guideId: string) => (
    <Link
      to={orgSectionPath(id)}
      aria-current={active === id ? 'page' : undefined}
      data-guide-id={guideId === 'people' ? 'teams-view-people' : 'teams-view-teams'}
      className={`${TAP_AREA_44_Y} inline-flex items-center justify-center h-8 max-md:h-[38px] max-md:rounded-[9px] max-md:flex-1 max-md:text-label px-3 rounded-lg text-sm transition-colors ${
        active === id
          ? 'bg-[rgb(var(--color-surface))] font-semibold text-[rgb(var(--color-text-primary))] shadow-sm max-md:bg-[rgb(var(--color-text-primary))] max-md:text-[rgb(var(--color-background))] max-md:shadow-none'
          : 'font-medium text-[rgb(var(--color-text-secondary))] hover:text-[rgb(var(--color-text-primary))]'
      }`}
    >
      {label}
    </Link>
  );
  return (
    <nav aria-label={t('orgNav.views')} className="flex md:inline-flex gap-0.5 p-0.5 mb-4 rounded-[10px] bg-[rgb(var(--color-hover))] max-md:rounded-[12px] max-md:bg-[rgb(var(--color-chip-page))] max-md:p-[3px]">
      {link('teams', t('orgNav.viewTeams'), 'teams')}
      {link('members', t('orgNav.viewPeople'), 'people')}
    </nav>
  );
};

export default OrgTeamsViews;
