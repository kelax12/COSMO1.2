// src/components/org-guide/OrgGuideLauncher.tsx
import { Suspense, useEffect, useState } from 'react';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import type { GuideViewer } from './guide-types';

const OrgGuideHost = lazyWithRetry(() => import('./OrgGuideHost'));

/**
 * Le guide entreprise s'ouvre par l'événement `open-org-guide` : menu du
 * compte sur ordinateur (`OrgSidebar`), feuille « Plus » sur mobile
 * (`MobileMoreSheet`). Aucun bouton flottant. Le tiroir, les scénarios et la
 * démo ne se chargent qu'à la première ouverture. `openAtMount` : `?guide=1`.
 */
export function OrgGuideLauncher({ viewer, openAtMount }: { viewer: GuideViewer; openAtMount: boolean }) {
  const [state, setState] = useState<'idle' | 'open' | 'closed'>(openAtMount ? 'open' : 'idle');
  useEffect(() => {
    const open = () => setState('open');
    window.addEventListener('open-org-guide', open);
    return () => window.removeEventListener('open-org-guide', open);
  }, []);
  if (state === 'idle') return null;
  return (
    <Suspense fallback={null}>
      <OrgGuideHost open={state === 'open'} onClose={() => setState('closed')} viewer={viewer} />
    </Suspense>
  );
}
