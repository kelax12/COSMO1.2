import { useIsMobile } from '@/lib/hooks/use-mobile';
import type { OrgTeam } from '@/modules/org-teams';
import ProjectTeamNames from './ProjectTeamNames';

/**
 * Le nom d'une carte projet. Bureau : il titre le groupe, au-dessus de la
 * carte. Téléphone (`inCard`) : il est la première ligne de la carte. Dessous, les
 * équipes concernées, et rien d'autre.
 */
const ProjectCardTitle = ({ name, dot, teams, inCard = false }: { name: string; dot: string; teams: OrgTeam[]; inCard?: boolean }) => {
  if (useIsMobile() !== inCard) return null;
  return (
    <div className={inCard ? 'px-4 pt-3' : 'px-1 pt-1'}>
      <h3 className="flex items-center gap-2 text-base font-semibold text-[rgb(var(--color-text-primary))] break-words">
        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dot}`} aria-hidden="true" />
        <span className="min-w-0">{name}</span>
      </h3>
      <ProjectTeamNames teams={teams} className="pl-[18px]" />
    </div>
  );
};

export default ProjectCardTitle;
