// Santé déclarée d'un objectif (mig. 273) : au repos on lit la valeur, un clic
// déplie les choix dans la carte. Rien d'autre à remplir.
import { useId, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ChevronDown } from 'lucide-react';
import { getDateLocale } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { useSetTeamOKRHealth, type TeamOKR } from '@/modules/team-okrs';
import HealthChoices from './HealthChoices';
import { ProjectHealthBadge } from './ProjectHealthSection';

const OkrHealthControl = ({ okr, canEdit }: { okr: TeamOKR; canEdit: boolean }) => {
  const { t: pf } = useT('portfolio');
  const setHealth = useSetTeamOKRHealth(okr.orgId);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  // Colonne absente en base : la santé n'existe pas encore, on n'en dit rien.
  if (okr.health === undefined) return null;

  const value = okr.health
    ? <ProjectHealthBadge health={okr.health} />
    : <span className="text-[rgb(var(--color-text-muted))]">{pf('attention.undeclared')}</span>;

  if (!canEdit) {
    return (
      <p className="mt-2 text-xs">
        <span className="sr-only">{pf('attention.health')} </span>{value}
      </p>
    );
  }

  return (
    <div data-guide-id="okr-health" className="mt-2 text-xs">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={pf('lotSante.okrHealthAria', {
          title: okr.title,
          health: okr.health ? pf(`health.${okr.health}`) : pf('attention.undeclared'),
        })}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-1 max-md:min-h-touch rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
      >
        {value}
        <ChevronDown size={12} aria-hidden="true" className={`text-[rgb(var(--color-text-muted))] ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={panelId} className="mt-2 space-y-1.5">
          <HealthChoices
            value={okr.health}
            disabled={setHealth.isPending}
            onChange={(health) => setHealth.mutate({ okrId: okr.id, health }, { onSuccess: () => setOpen(false) })}
          />
          {okr.healthUpdatedAt && (
            <p className="text-[rgb(var(--color-text-muted))]">
              {pf('lotSante.declaredOn', { date: format(parseISO(okr.healthUpdatedAt), 'd MMM yyyy', { locale: getDateLocale() }) })}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default OkrHealthControl;
