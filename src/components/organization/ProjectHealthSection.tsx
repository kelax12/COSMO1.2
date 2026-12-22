// Santé déclarée d'un projet (mig. 190) — « dans les temps », « à risque »,
// « en difficulté », avec une note. C'est une DÉCLARATION de qui pilote, pas
// un calcul : l'avancement dit combien de tâches sont faites, la santé dit si
// le projet tiendra. Passer à « à risque » prévient le responsable, les
// co-pilotes et les suiveurs (notification `project_at_risk`).

import { Activity, ChevronDown } from 'lucide-react';
import type { TeamProject, TeamProjectHealth } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import ProjectCheckin from './ProjectCheckin';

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
  editing: boolean;
  /** Absent sans le droit de déclarer la santé. */
  onEdit?: () => void;
  onClose: () => void;
}

const ProjectHealthSection = ({ project, editing, onEdit, onClose }: ProjectHealthSectionProps) => {
  const { t: pf } = useT('portfolio');
  const current = project.health
    ? <ProjectHealthBadge health={project.health} />
    : <span className="italic text-[rgb(var(--color-text-muted))]">{pf('attention.undeclared')}</span>;

  return (
    <section aria-labelledby={`health-${project.id}`} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-4">
      <h3 id={`health-${project.id}`} className="flex items-center gap-1.5 mb-2 text-sm font-bold text-[rgb(var(--color-text-primary))]">
        <Activity size={14} aria-hidden="true" /> {pf('health.title')}
      </h3>

      {editing ? (
        <ProjectCheckin project={project} onClose={onClose} focusOnOpen />
      ) : (
        <div className="space-y-1.5 text-sm">
          {onEdit ? (
            <button
              type="button"
              onClick={onEdit}
              aria-expanded={false}
              aria-label={pf('attention.healthAria', {
                name: project.name,
                health: project.health ? pf(`health.${project.health}`) : pf('attention.undeclared'),
              })}
              className="inline-flex items-center gap-1.5 min-h-11 md:min-h-8 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
            >
              {current}
              <ChevronDown size={14} className="shrink-0 text-[rgb(var(--color-text-muted))]" aria-hidden="true" />
            </button>
          ) : current}
          {project.healthNote && (
            <p className="whitespace-pre-line text-[rgb(var(--color-text-secondary))]">{project.healthNote}</p>
          )}
        </div>
      )}
    </section>
  );
};

export default ProjectHealthSection;
