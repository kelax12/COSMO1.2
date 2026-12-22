// Onglets de la fiche projet. L'onglet est dans l'adresse (`?ptab=`) : un lien
// vers un projet sans lui ouvre la vue d'ensemble.

import type { KeyboardEvent } from 'react';
import { useT } from '@/i18n/useT';
import { PROJECT_TABS, type ProjectTab } from './project-tabs.helpers';

interface ProjectDetailTabsProps {
  tab: ProjectTab;
  onChange: (tab: ProjectTab) => void;
  taskCount: number;
}

const ProjectDetailTabs = ({ tab, onChange, taskCount }: ProjectDetailTabsProps) => {
  const { t: pf } = useT('portfolio');

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = PROJECT_TABS.indexOf(tab);
    const last = PROJECT_TABS.length - 1;
    const next = e.key === 'ArrowRight' ? (i === last ? 0 : i + 1)
      : e.key === 'ArrowLeft' ? (i === 0 ? last : i - 1)
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : null;
    if (next === null) return;
    e.preventDefault();
    onChange(PROJECT_TABS[next]);
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  };

  return (
    <div role="tablist" aria-label={pf('attention.tabsAria')} className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-[rgb(var(--color-border))]">
      {PROJECT_TABS.map((id) => (
        <button
          key={id}
          type="button"
          role="tab"
          id={`project-tab-${id}`}
          aria-selected={tab === id}
          aria-controls="project-tabpanel"
          tabIndex={tab === id ? 0 : -1}
          onClick={() => onChange(id)}
          onKeyDown={onKeyDown}
          className={`shrink-0 h-11 md:h-10 px-2.5 sm:px-3 -mb-px border-b-2 text-sm font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--color-accent))] ${
            tab === id
              ? 'border-[rgb(var(--color-accent))] text-[rgb(var(--color-text-primary))]'
              : 'border-transparent text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]'
          }`}
        >
          {pf(`attention.tab.${id}`)}
          {id === 'tasks' && <span className="ml-1 font-normal tabular-nums">{taskCount}</span>}
        </button>
      ))}
    </div>
  );
};

export default ProjectDetailTabs;
