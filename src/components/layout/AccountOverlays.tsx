// ═══════════════════════════════════════════════════════════════════
// Menu compte (mig. 270, lot 2) : la bulle de la boîte, ancrée à l'avatar sur
// desktop, et la confirmation de déconnexion. La feuille « Plus » du mobile
// les demande par évènement (`open-inbox`, `open-logout-confirm`), comme le
// « + » et le signalement de bug. Sorti de `Layout` pour sa complexité ;
// `AccountMenu` (desktop) envoie les mêmes évènements.
// ═══════════════════════════════════════════════════════════════════
import React, { Suspense, useEffect, useState } from 'react';
import { accountAnchorRef } from './account-anchor';
import { lazyWithRetry } from '@/lib/lazy-with-retry';
import LogoutConfirmDialog from './LogoutConfirmDialog';

// La même bulle que celle de l'Aperçu, chargée au premier clic, avec les
// catalogues qu'elle lit.
const InboxMenu = lazyWithRetry(() => import('../InboxMenu'), ['overlays', 'tasks', 'org']);

/** Monté une fois dans `Layout`, mobile et desktop : écoute les deux évènements. */
export const AccountOverlays: React.FC = () => {
  const [inboxOpen, setInboxOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  useEffect(() => {
    const openInbox = () => setInboxOpen(true);
    const openLogout = () => setLogoutOpen(true);
    window.addEventListener('open-inbox', openInbox);
    window.addEventListener('open-logout-confirm', openLogout);
    return () => {
      window.removeEventListener('open-inbox', openInbox);
      window.removeEventListener('open-logout-confirm', openLogout);
    };
  }, []);
  return (
    <>
      {inboxOpen && (
        <Suspense fallback={null}>
          <InboxMenu anchorRef={accountAnchorRef} open onOpenChange={setInboxOpen} />
        </Suspense>
      )}
      <LogoutConfirmDialog open={logoutOpen} onOpenChange={setLogoutOpen} />
    </>
  );
};
