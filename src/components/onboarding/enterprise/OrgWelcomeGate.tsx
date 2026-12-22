import { Suspense, useState } from 'react';
import { PlayCircle } from 'lucide-react';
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
  /** Le lien de la démo n'est posé que sur l'Aperçu. */
  onOverview: boolean;
}

/**
 * Qui voit la vidéo d'accueil, et quand.
 *
 * Entreprise réelle : au premier passage, ouverte d'elle-même, une fois par
 * entreprise et par appareil. Démo : jamais d'elle-même (le produit d'abord),
 * un lien discret sur l'Aperçu la lance.
 */
const OrgWelcomeGate = ({
  orgId, orgName, userId, members, isDemo, arrivedBare, hasEntityParam, onOverview,
}: OrgWelcomeGateProps) => {
  const { t } = useT('orgAdmin');
  const [closed, setClosed] = useState(false);
  const [requested, setRequested] = useState(false);
  const firstVisit = !isDemo && arrivedBare && !closed && !hasEntityParam
    && joinedSinceWelcome(members, userId) && !readMemberWelcomeSeen(orgId, userId);

  return (
    <>
      {isDemo && onOverview && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setRequested(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm text-[rgb(var(--color-text-secondary))] underline-offset-4 hover:text-[rgb(var(--color-text-primary))] hover:underline"
          >
            <PlayCircle size={15} aria-hidden="true" />
            {t('page.demoVideoLink')}
          </button>
        </div>
      )}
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
