// src/components/org-guide/OrgGuideLauncher.tsx
import { Suspense, useEffect, useState } from 'react';
import { Compass } from 'lucide-react';
import { useT } from '@/i18n/useT';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { GuideViewer } from './guide-types';

const OrgGuideHost = lazyWithRetry(() => import('./OrgGuideHost'));

/**
 * Sur ordinateur, le guide entreprise s'ouvre par la boussole en bas à droite,
 * la même que celle du guide perso ; sur mobile, par la feuille « Plus »
 * (`MobileMoreSheet`, événement `open-org-guide`). Le tiroir, les scénarios et
 * la démo ne se chargent qu'à la première ouverture. `openAtMount` : `?guide=1`,
 * que pose aussi Paramètres → Aide → Guide.
 */
export function OrgGuideLauncher({ viewer, openAtMount }: { viewer: GuideViewer; openAtMount: boolean }) {
  const { t } = useT('common');
  const [state, setState] = useState<'idle' | 'open' | 'closed'>(openAtMount ? 'open' : 'idle');
  useEffect(() => {
    const open = () => setState('open');
    window.addEventListener('open-org-guide', open);
    return () => window.removeEventListener('open-org-guide', open);
  }, []);
  return (
    <>
      <button
        type="button"
        aria-label={t('nav.persoGuide')}
        title={t('nav.persoGuide')}
        data-org-guide-fab=""
        onClick={() => setState('open')}
        className="fixed bottom-6 right-6 z-40 hidden h-12 w-12 items-center justify-center rounded-full border border-border bg-card text-primary shadow-md hover:bg-accent md:flex"
      >
        <Compass className="h-5 w-5" aria-hidden="true" />
      </button>
      {state !== 'idle' && (
        <Suspense fallback={null}>
          <OrgGuideHost open={state === 'open'} onClose={() => setState('closed')} viewer={viewer} />
        </Suspense>
      )}
    </>
  );
}
