import type { OrgTeam } from '@/modules/org-teams';
import TeamColorDot from './TeamColorDot';

/** Les équipes concernées, sous le nom d'un projet. Rien d'autre n'y vient. */
const ProjectTeamNames = ({ teams, className = '' }: { teams: OrgTeam[]; className?: string }) => (
  teams.length === 0 ? null : (
    <span className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-caption text-[rgb(var(--color-text-muted))] ${className}`}>
      {teams.map((team) => (
        <span key={team.id} className="inline-flex items-center gap-1"><TeamColorDot color={team.color} size={6} />{team.name}</span>
      ))}
    </span>
  )
);

export default ProjectTeamNames;
