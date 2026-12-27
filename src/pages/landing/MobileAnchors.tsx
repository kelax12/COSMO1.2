import React, { Fragment } from 'react';
import { useT } from '@/i18n/useT';
import { flatAnchors } from './anchors';
import { ModulesGrid } from './ModulesMenu';
import type { LandingTrack } from './use-landing-track';

interface MobileAnchorsProps {
  track: LandingTrack;
  active: string | null;
  onNavigate: () => void;
}

/** Sommaire du parcours dans le menu burger, qui remplace celui de la rangée. */
const MobileAnchors: React.FC<MobileAnchorsProps> = ({ track, active, onNavigate }) => {
  const { t } = useT('landing');
  return (
    <>
      {flatAnchors(track).map(({ href, labelKey, modules }) => (
        <Fragment key={href}>
          <a
            href={href}
            onClick={onNavigate}
            aria-current={href === `#${active}` ? 'location' : undefined}
            className={`font-medium transition-colors px-3 py-2.5 rounded-lg ${
              track === 'entreprise'
                ? 'text-slate-300 hover:text-white hover:bg-white/[0.06] aria-[current=location]:text-white aria-[current=location]:bg-white/[0.06]'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.04] aria-[current=location]:text-slate-900 aria-[current=location]:bg-slate-900/[0.04]'
            }`}
          >
            {t(labelKey)}
          </a>
          {modules && <ModulesGrid onNavigate={onNavigate} />}
        </Fragment>
      ))}
    </>
  );
};

export default MobileAnchors;
