// Le périmètre de la revue : au repos on lit la valeur, un clic déplie les
// choix dessous. Un périmètre restreint, jamais n'élargit.
import { useId, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { BUTTON, SECONDARY, PRIMARY } from './apercu-decisions.styles';

export interface ScopeChoice {
  value: string;
  label: string;
}

interface Props {
  value: string;
  base: ScopeChoice;
  teams: ScopeChoice[];
  projects: ScopeChoice[];
  onChange: (value: string) => void;
}

const WeeklyReviewScope = ({ value, base, teams, projects, onChange }: Props) => {
  const { t } = useT('orgAdmin');
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = [base, ...teams, ...projects].find((c) => c.value === value) ?? base;
  const group = (label: string | null, choices: ScopeChoice[]) =>
    choices.length > 0 && (
      <div role="group" aria-label={label ?? t('weeklyReview.scopeLabel')} className="flex flex-wrap items-center gap-2">
        {label && <span className="text-xs font-semibold text-[rgb(var(--color-text-muted))]">{label}</span>}
        {choices.map((c) => (
          <button
            key={c.value}
            type="button"
            aria-pressed={c.value === current.value}
            className={c.value === current.value ? PRIMARY : SECONDARY}
            onClick={() => { onChange(c.value); setOpen(false); }}
          >
            {c.label}
          </button>
        ))}
      </div>
    );

  return (
    <div>
      <button
        type="button"
        className={`${BUTTON} -ml-3 text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))]`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${t('weeklyReview.scopeLabel')} : ${current.label}`}
        onClick={() => setOpen((v) => !v)}
      >
        {current.label}
        <ChevronDown size={14} aria-hidden="true" className={open ? 'rotate-180' : ''} />
      </button>
      {open && (
        <div id={id} className="mt-2 space-y-2">
          {group(null, [base])}
          {group(t('weeklyReview.scopeTeams'), teams)}
          {group(t('weeklyReview.scopeProjects'), projects)}
        </div>
      )}
    </div>
  );
};

export default WeeklyReviewScope;
