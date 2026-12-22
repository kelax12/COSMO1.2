// Santé déclarée d'un projet (mig. 190) — « dans les temps », « à risque »,
// « en difficulté », avec une note. C'est une DÉCLARATION de qui pilote, pas
// un calcul : l'avancement dit combien de tâches sont faites, la santé dit si
// le projet tiendra. Passer à « à risque » prévient le responsable, les
// co-pilotes et les suiveurs (notification `project_at_risk`).

import { format, parseISO } from 'date-fns';
import { Activity } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import type { TeamProject, TeamProjectHealth } from '@/modules/team-projects';
import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import ProjectCheckin from './ProjectCheckin';
import ProjectHealthHistory from './ProjectHealthHistory';
import type { ProjectFacts } from './project-attention.helpers';

const PROJECT_HEALTH_META: Record<TeamProjectHealth, { dot: string; soft: string }> = {
  on_track: { dot: 'bg-emerald-500', soft: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  at_risk: { dot: 'bg-amber-500', soft: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  off_track: { dot: 'bg-red-500', soft: 'bg-red-500/10 text-red-600 dark:text-red-400' },
};

/** Pastille de santé, réutilisée par la page projet et le portefeuille. */
export const ProjectHealthBadge = ({ health }: { health: TeamProjectHealth | null | undefined }) => {
  const { t: pf } = useT('portfolio');
  if (!health) return null;
  return (
    <span className={`inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full ${PROJECT_HEALTH_META[health].soft}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${PROJECT_HEALTH_META[health].dot}`} aria-hidden="true" />
      {pf(`health.${health}`)}
    </span>
  );
};

interface ProjectHealthSectionProps {
  project: TeamProject;
  members: OrgMember[];
  facts: ProjectFacts;
  /** Le point est-il déplié ? L'ouverture vient du bouton « Faire le point ». */
  editing: boolean;
  focusOnOpen: boolean;
  onClose: () => void;
  /** Le responsable n'a pas fait son point cette semaine. */
  invited: boolean;
}

const ProjectHealthSection = ({ project, members, facts, editing, focusOnOpen, onClose, invited }: ProjectHealthSectionProps) => {
  const { t: pf } = useT('portfolio');
  const author = project.healthUpdatedBy ? members.find((m) => m.userId === project.healthUpdatedBy) : undefined;

  return (
    <section aria-labelledby={`health-${project.id}`} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
      <h3 id={`health-${project.id}`} className="flex items-center gap-1.5 mb-2 text-sm font-bold text-[rgb(var(--color-text-primary))]">
        <Activity size={14} aria-hidden="true" /> {editing ? pf('attention.checkinTitle') : pf('health.title')}
      </h3>

      {editing ? (
        <>
          {invited && <p className="mb-2 text-sm text-[rgb(var(--color-text-secondary))]">{pf('attention.invite')}</p>}
          <ProjectCheckin project={project} facts={facts} onClose={onClose} focusOnOpen={focusOnOpen} />
        </>
      ) : project.health ? (
        <div className="space-y-1.5 text-sm">
          <ProjectHealthBadge health={project.health} />
          {project.healthNote && (
            <p className="whitespace-pre-line text-[rgb(var(--color-text-secondary))]">{project.healthNote}</p>
          )}
          {project.healthUpdatedAt && (
            <p className="text-xs text-[rgb(var(--color-text-muted))]">
              {pf('health.updatedBy', {
                name: author?.displayName ?? pf('health.someone'),
                date: format(parseISO(project.healthUpdatedAt), 'd MMM yyyy', { locale: getDateLocale() }),
              })}
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-[rgb(var(--color-text-muted))]">{pf('health.none')}</p>
      )}
      <ProjectHealthHistory projectId={project.id} />
    </section>
  );
};

export default ProjectHealthSection;
