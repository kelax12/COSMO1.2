import { Suspense, useState } from 'react';
import { Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { KeyOf } from '@/i18n/catalog';
import { useT } from '@/i18n/useT';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { creatableKinds, type OrgCreateKind } from './org-create-kinds';
import type { OrgCreateContextProps } from './OrgCreateWindows';

// Les fenêtres n'arrivent qu'au premier choix.
const OrgCreateWindows = lazyWithRetry(() => import('./OrgCreateWindows'));

const LABEL: Record<Exclude<OrgCreateKind, 'okr'>, KeyOf<'orgAdmin'>> = {
  task: 'orgNav.createTask',
  project: 'orgNav.createProject',
  event: 'orgNav.createEvent',
  invite: 'orgNav.createInvite',
};

export interface OrgCreateMenuProps extends OrgCreateContextProps {
  can: Parameters<typeof creatableKinds>[0];
  /** Mobile : le « + » seul, 44 px. */
  compact?: boolean;
}

/** Menu « Créer » de l'Aperçu : rouvre les fenêtres de création de chaque écran. */
const OrgCreateMenu = ({ can, compact = false, ...context }: OrgCreateMenuProps) => {
  const { t } = useT('orgAdmin');
  const { t: tOrg } = useT('org');
  const [kind, setKind] = useState<OrgCreateKind | null>(null);
  const kinds = creatableKinds(can, context.isAdmin);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={compact ? t('orgNav.create') : undefined}
          data-org-create=""
          data-guide-id="overview-create"
          className={compact
            ? '-mr-2.5 flex size-11 items-center justify-center text-[rgb(var(--color-text-primary))]'
            : 'inline-flex items-center gap-1.5 h-9 px-3 rounded-lg text-sm font-semibold bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:opacity-90 transition-opacity'}
        >
          <Plus size={compact ? 24 : 16} strokeWidth={compact ? 1.8 : 2} aria-hidden="true" />
          {!compact && t('orgNav.create')}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[180px]">
          {kinds.map((k) => (
            <DropdownMenuItem key={k} data-guide-id={k === 'event' ? 'overview-create-event' : undefined} onSelect={() => setKind(k)} className="max-md:min-h-touch">
              {k === 'okr' ? tOrg('tabs.okr') : t(LABEL[k])}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      {kind && (
        <Suspense fallback={null}>
          <OrgCreateWindows kind={kind} onClose={() => setKind(null)} {...context} />
        </Suspense>
      )}
    </>
  );
};

export default OrgCreateMenu;
