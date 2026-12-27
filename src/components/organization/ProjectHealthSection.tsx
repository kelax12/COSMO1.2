// Santé déclarée d'un projet (mig. 190) — « dans les temps », « à risque »,
// « en difficulté », avec une note. C'est une DÉCLARATION de qui pilote, pas
// un calcul : l'avancement dit combien de tâches sont faites, la santé dit si
// le projet tiendra. Passer à « à risque » prévient le responsable, les
// co-pilotes et les suiveurs (notification `project_at_risk`).

import type { TeamProject, TeamProjectHealth } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import ProjectCheckin from './ProjectCheckin';

const PROJECT_HEALTH_META: Record<TeamProjectHealth, { dot: string; soft: string }> = {
  on_track: { dot: 'bg-emerald-500', soft: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' },
  at_risk: { dot: 'bg-amber-500', soft: 'bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  off_track: { dot: 'bg-red-500', soft: 'bg-red-500/10 text-red-600 dark:text-red-400' },
};

const HEALTH_TEXT: Record<TeamProjectHealth, string> = {
  on_track: 'text-emerald-700 dark:text-emerald-400',
  at_risk: 'text-amber-700 dark:text-amber-400',
  off_track: 'text-[rgb(var(--color-danger-text))]',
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
  editing: boolean;
  /** Absent sans le droit de déclarer la santé. */
  onEdit?: () => void;
  onClose: () => void;
}

const ProjectHealthSection = ({ project, editing, onEdit, onClose }: ProjectHealthSectionProps) => {
  const { t: pf } = useT('portfolio');
  const label = project.health ? pf(`health.${project.health}`) : pf('attention.undeclared');
  const tone = project.health ? HEALTH_TEXT[project.health] : 'text-[rgb(var(--color-text-muted))]';

  return (
    <section data-guide-id="project-health" aria-labelledby={`health-${project.id}`} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-5">
      <h3 id={`health-${project.id}`} className={editing ? 'mb-2 text-base font-semibold text-[rgb(var(--color-text-primary))]' : 'sr-only'}>
        {pf('health.title')}
      </h3>

      {editing ? (
        <ProjectCheckin project={project} onClose={onClose} focusOnOpen />
      ) : (
        <>
          <div className="flex items-center justify-between gap-3">
            <p className={`text-lg font-bold ${tone}`}>{label}</p>
            {onEdit && (
              <button
                type="button"
                onClick={onEdit}
                aria-expanded={false}
                aria-label={pf('attention.healthAria', { name: project.name, health: label })}
                className="min-h-11 md:min-h-8 px-2 -mr-2 rounded-md text-sm font-semibold text-[rgb(var(--color-accent-text))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
              >
                {pf('attention.editHealth')}
              </button>
            )}
          </div>
          {project.healthNote && (
            <p className="mt-1 whitespace-pre-line text-base text-[rgb(var(--color-text-primary))]">{project.healthNote}</p>
          )}
        </>
      )}
    </section>
  );
};

export default ProjectHealthSection;
