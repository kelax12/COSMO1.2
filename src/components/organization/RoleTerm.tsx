import { Suspense } from 'react';
import { HelpCircle } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useT } from '@/i18n/useT';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { OrgTerm } from './org-glossary';

const RoleTermCard = lazyWithRetry(() => import('./RoleTermCard'), ['org', 'orgAccount']);

/**
 * Un rôle (ou un objet) nommé à l'écran, avec sa définition à portée de clic.
 *
 * La définition ne s'ouvre QUE sur un geste (clic ou Entrée sur le « ? ») :
 * jamais au montage ni au focus.
 */
const RoleTerm = ({ term, children, label, className = '' }: {
  term: OrgTerm;
  /** Libellé affiché avant le « ? ». Absent : le « ? » seul (à côté d'un bouton,
   *  jamais DANS un bouton : deux contrôles imbriqués). */
  children?: string;
  /** Nom du terme pour le lecteur d'écran quand rien n'est affiché. */
  label?: string;
  className?: string;
}) => {
  const { t } = useT('org');
  // Le libellé affiché nomme le terme : la définition, elle, se charge à l'ouverture.
  const name = children ?? label ?? '';

  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`}>
      {children}
      <Popover>
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={(e) => e.stopPropagation()}
            aria-label={t('glossary.termHelp', { term: name })}
            className="max-md:hidden inline-flex items-center justify-center w-4 h-4 rounded-full text-current opacity-60 hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]"
          >
            <HelpCircle size={11} aria-hidden="true" />
          </button>
        </PopoverTrigger>
        <PopoverContent
          className="z-[10001] w-72 text-xs normal-case tracking-normal font-normal bg-[rgb(var(--color-surface))] text-[rgb(var(--color-text-secondary))] border-[rgb(var(--color-border))]"
          onClick={(e) => e.stopPropagation()}
        >
          <Suspense fallback={<p className="text-sm font-semibold text-[rgb(var(--color-text-primary))]">{name}</p>}>
            <RoleTermCard term={term} />
          </Suspense>
        </PopoverContent>
      </Popover>
    </span>
  );
};

export default RoleTerm;
