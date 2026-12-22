import React, { Suspense, useState } from 'react';
import { useNavigate } from 'react-router';
import { AnimatePresence } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { navEntryOf, ORG_SECTIONS } from './org-sections';
import type { OrgAccess } from './use-org-access';
import { useOrgNavItems } from './use-org-nav-items';

// La feuille n'arrive qu'au premier toucher (budget de `OrganizationPage`).
const SectionSheet = lazyWithRetry(() => import('./OrgSectionSheet'));

interface Props {
  orgId: string;
  userId: string | undefined;
  access: OrgAccess;
  /** Section servie ; Personnes et Équipes partagent l'entrée « Équipes ». */
  activeId: string;
  onSearch: () => void;
}

/**
 * Sélecteur de section de l'espace entreprise, sur MOBILE (sous `md`).
 *
 * Mêmes entrées et même ordre que la barre de gauche du desktop
 * (`useOrgNavItems`). Ici, la section courante est un bouton pleine largeur
 * (« Projets ▾ ») qui ouvre une feuille du bas en grille.
 *
 * La feuille (`OrgSectionSheet`) arrive en lazy au premier toucher.
 */
const OrgSectionSwitcher: React.FC<Props> = ({ orgId, userId, access, activeId, onSearch }) => {
  const { t } = useT('org');
  const { t: tOrgAdmin } = useT('orgAdmin');
  const items = useOrgNavItems(access);
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const entryId = navEntryOf(activeId);
  // Section masquée de la navigation (Statistiques) : son libellé vient du
  // registre, sinon le bouton s'afficherait VIDE (maquette 275).
  const hidden = ORG_SECTIONS.find((s) => s.id === activeId);
  const active = items.find((item) => item.id === entryId)
    ?? (hidden && { label: t(hidden.labelKey), Icon: hidden.Icon });
  const go = (href: string) => { setOpen(false); navigate(href); };

  return (
    <div className="md:hidden mb-5">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={tOrgAdmin('sideNav.switchSection', { section: active?.label ?? '' })}
        data-org-section-switcher=""
        className="w-full flex items-center gap-2.5 px-4 min-h-touch rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] text-left active:bg-[rgb(var(--color-hover))] transition-colors"
      >
        {active && <active.Icon size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-accent-solid))]" />}
        <span className="flex-1 min-w-0 truncate text-body font-semibold text-[rgb(var(--color-text-primary))]">
          {active?.label}
        </span>
        {/* Aucun nombre ici (maquette 226) : la seule pastille est sur Aperçu, dans la feuille. */}
        <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
      </button>

      <AnimatePresence>
        {open && (
          <Suspense key="org-section-sheet" fallback={null}>
            <SectionSheet
              orgId={orgId}
              userId={userId}
              items={items}
              activeId={entryId}
              onClose={() => setOpen(false)}
              onGo={go}
              onSearch={() => { setOpen(false); onSearch(); }}
            />
          </Suspense>
        )}
      </AnimatePresence>
    </div>
  );
};

export default OrgSectionSwitcher;
