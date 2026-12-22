// Frise de santé d'un projet, une case par semaine (mig. 274). Chaque état a son
// icône ET son texte : la couleur ne porte jamais seule l'information.
import { format } from 'date-fns';
import { CircleCheck, CircleDashed, OctagonAlert, TriangleAlert, type LucideIcon } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { useProjectHealthPoints, type TeamProjectHealth } from '@/modules/team-projects';
import { healthWeeks } from './health-history.helpers';

const LOOK: Record<TeamProjectHealth, { Icon: LucideIcon; className: string }> = {
  on_track: { Icon: CircleCheck, className: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' },
  at_risk: { Icon: TriangleAlert, className: 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400' },
  off_track: { Icon: OctagonAlert, className: 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-400' },
};
const NO_POINT = { Icon: CircleDashed, className: 'border-dashed border-[rgb(var(--color-border))] text-[rgb(var(--color-text-muted))]' };

/** Rien si l'historique n'existe pas en base, ou si aucun point n'est connu. */
const ProjectHealthHistory = ({ projectId }: { projectId: string }) => {
  const { t: pf } = useT('portfolio');
  const { data: points } = useProjectHealthPoints(projectId);
  const weeks = healthWeeks(points ?? [], new Date());
  if (weeks.length === 0) return null;

  return (
    <div className="mt-4 pt-3 border-t border-[rgb(var(--color-border))]">
      <h4 id={`health-history-${projectId}`} className="mb-2 text-xs font-semibold text-[rgb(var(--color-text-secondary))]">
        {pf('lotSante.history')}
      </h4>
      <ol aria-labelledby={`health-history-${projectId}`} className="grid grid-cols-5 gap-1 sm:gap-1.5">
        {weeks.map(({ start, isoWeek, point }) => {
          const { Icon, className } = point ? LOOK[point.health] : NO_POINT;
          return (
            <li key={start.getTime()} className="min-w-0 text-center">
              <span className="sr-only">
                {pf('lotSante.weekOf', { date: format(start, 'd MMMM', { locale: getDateLocale() }) })}
              </span>
              <span className={`flex h-full min-h-14 flex-col items-center justify-center gap-1 rounded-lg border px-0.5 sm:px-1 py-1.5 ${className}`}>
                <Icon size={14} className="shrink-0" aria-hidden="true" />
                <span className="max-w-full break-words text-caption font-semibold leading-tight">
                  {point ? pf(`health.${point.health}`) : pf('lotSante.noPoint')}
                </span>
                <span className="text-caption tabular-nums leading-none" aria-hidden="true">
                  {pf('lotSante.weekShort', { week: isoWeek })}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

export default ProjectHealthHistory;
