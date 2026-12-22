import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { safeGetItem, safeParse, safeSetItem } from '@/lib/safe-json';

type BlockId = 'tasks' | 'projects' | 'okr';

/** Préférence d'affichage de ce navigateur : les blocs repliés, toutes équipes confondues. */
const STORAGE_KEY = 'cosmo_team_page_collapsed';

const readCollapsed = (): string[] => {
  const stored = safeParse<unknown>(safeGetItem(STORAGE_KEY));
  return Array.isArray(stored) ? stored.filter((x): x is string => typeof x === 'string') : [];
};

/** Bloc repliable de la page d'une équipe. Replié : le titre, le nombre, le bouton. */
const TeamPageBlock = ({ id, icon, title, count, children }: {
  id: BlockId;
  icon: ReactNode;
  title: string;
  count: number;
  children: ReactNode;
}) => {
  const [open, setOpen] = useState(() => !readCollapsed().includes(id));
  const contentId = useId();
  const titleId = `team-${id}-title`;
  const toggle = () => {
    const others = readCollapsed().filter((x) => x !== id);
    safeSetItem(STORAGE_KEY, JSON.stringify(open ? [...others, id] : others));
    setOpen(!open);
  };
  return (
    <section aria-labelledby={titleId} className="border-t first-of-type:border-t-0 border-[rgb(var(--color-border))]">
      <h3 id={titleId}>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={contentId}
          className="flex w-full items-center gap-2 px-5 min-h-12 text-left text-sm font-semibold text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-hover))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[rgb(var(--color-accent))]"
        >
          {icon}
          {title}
          <span className="font-normal tabular-nums text-[rgb(var(--color-text-muted))]">{count}</span>
          <ChevronDown size={16} aria-hidden="true" className={`ml-auto shrink-0 ${open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      <div id={contentId} hidden={!open}>{children}</div>
    </section>
  );
};

export default TeamPageBlock;
