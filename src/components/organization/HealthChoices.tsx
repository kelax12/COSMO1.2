// Les trois états de santé, dépliés dans le flux : partagé par le point d'un
// projet et la santé d'un objectif. Aucun menu qui recouvre la page.
import type { TeamProjectHealth } from '@/modules/team-projects';
import { useT } from '@/i18n/useT';
import { HEALTH_DOT, HEALTHS } from './health-state.helpers';

interface HealthChoicesProps {
  value: TeamProjectHealth | '' | null | undefined;
  onChange: (health: TeamProjectHealth) => void;
  disabled?: boolean;
}

const HealthChoices = ({ value, onChange, disabled }: HealthChoicesProps) => {
  const { t: pf } = useT('portfolio');
  return (
    <div role="radiogroup" aria-label={pf('attention.health')} className="flex flex-wrap gap-1.5">
      {HEALTHS.map((h) => (
        <button
          key={h}
          type="button"
          role="radio"
          aria-checked={value === h}
          disabled={disabled}
          onClick={() => onChange(h)}
          className={`inline-flex items-center gap-1.5 h-11 md:h-8 px-3 rounded-lg text-xs font-semibold border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))] disabled:opacity-60 ${
            value === h
              ? 'border-[rgb(var(--color-accent))] bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-primary))]'
              : 'border-[rgb(var(--color-border))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]'
          }`}
        >
          <span className={`w-2 h-2 rounded-full ${HEALTH_DOT[h]}`} aria-hidden="true" />
          {pf(`health.${h}`)}
        </button>
      ))}
    </div>
  );
};

export default HealthChoices;
