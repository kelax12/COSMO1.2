import { Suspense, useState, type ReactNode } from 'react';
import { PlayCircle } from 'lucide-react';
import { ApercuToolbarLead } from '@/components/organization/apercu-toolbar-lead';
import type { OrgMember } from '@/modules/organizations';
import { useT } from '@/i18n/useT';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import { joinedSinceWelcome, markMemberWelcomeSeen, readMemberWelcomeSeen } from './ent-onboarding';

const OrgWelcomeVideo = lazyWithRetry(() => import('./OrgWelcomeVideo'), ['onboarding']);

interface OrgWelcomeGateProps {
  orgId: string;
  orgName: string;
  userId: string;
  members: OrgMember[];
  isDemo: boolean;
  /** Arrivée sans aucun paramètre d'URL, décidée à l'arrivée. */
  arrivedBare: boolean;
  hasEntityParam: boolean;
  /** La page : le lien de la démo s'y pose dans la barre de l'Aperçu. */
  children: ReactNode;
}

/**
 * Qui voit la vidéo d'accueil, et quand.
 *
 * Entreprise réelle : au premier passage, ouverte d'elle-même, une fois par
 * entreprise et par appareil. Démo : jamais d'elle-même (le produit d'abord),
 * un lien discret dans la barre de l'Aperçu (à gauche de « Modifier ») la lance.
 * Sous `sm`, l'icône seule.
 */
const OrgWelcomeGate = ({
  orgId, orgName, userId, members, isDemo, arrivedBare, hasEntityParam, children,
}: OrgWelcomeGateProps) => {
  const { t } = useT('orgAdmin');
  const [closed, setClosed] = useState(false);
  const [requested, setRequested] = useState(false);
  const firstVisit = !isDemo && arrivedBare && !closed && !hasEntityParam
    && joinedSinceWelcome(members, userId) && !readMemberWelcomeSeen(orgId, userId);

  const link = isDemo && (
    <button
      type="button"
      onClick={() => setRequested(true)}
      aria-label={t('page.demoVideoLink')}
      className="min-h-touch min-w-touch inline-flex items-center justify-center gap-1.5 rounded-xl px-2 text-sm text-[rgb(var(--color-text-secondary))] underline-offset-4 hover:text-[rgb(var(--color-text-primary))] hover:underline"
    >
      <PlayCircle size={15} aria-hidden="true" />
      <span className="hidden sm:inline">{t('page.demoVideoLink')}</span>
    </button>
  );

  return (
    <>
      <ApercuToolbarLead.Provider value={link || null}>{children}</ApercuToolbarLead.Provider>
      {(requested || firstVisit) && (
        <Suspense fallback={null}>
          <OrgWelcomeVideo
            orgName={orgName}
            onClose={() => {
              markMemberWelcomeSeen(orgId, userId);
              setClosed(true);
              setRequested(false);
            }}
          />
        </Suspense>
      )}
    </>
  );
};

export default OrgWelcomeGate;
