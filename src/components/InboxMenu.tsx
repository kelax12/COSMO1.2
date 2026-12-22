import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useIsMobile } from '@/lib/hooks/use-mobile';
import { Inbox } from 'lucide-react';
import { toast } from '@/lib/toast';
import { useFriends, useRemoveFriend } from '@/modules/friends';
import { useAuth } from '@/modules/auth/AuthContext';
import { useFriendTaskLinks } from './friends/useFriendTaskLinks';
import RemoveFriendConfirm from './RemoveFriendConfirm';
import { InboxAddFriend } from './friends/AddFriendForm';
import InboxFeed from './inbox/InboxFeed';
import { InboxEmpty, InboxFriendsList, InboxHeader, InboxTabs } from './inbox/InboxPanel';
import { useInboxFeed } from './inbox/useInboxFeed';
import { readSeenAt, writeSeenAt, type InboxTab } from './inbox/feed';
import { useT } from '@/i18n/useT';
import TouchTarget from '@/components/mobile/TouchTarget';

/**
 * Boîte de réception unifiée : une bulle (popover en portal, feuille du bas
 * sur mobile) qui réunit en UN flux tout ce qui attend une réponse : demandes
 * d'amis, tâches et listes partagées, invitations, demandes d'adhésion,
 * retraits et mentions d'entreprise.
 *
 * Onglets (Tout, Amis, Partages, Entreprise), groupes « Nouveau » / « Plus
 * tôt » (date de dernière ouverture, par appareil), réponse différée de
 * `UNDO_MS` derrière un toast « Annuler » : la ligne sort tout de suite, la
 * mutation part à l'échéance, ou au démontage si la page change avant.
 *
 * Le partage de tâches est gratuit (canal d'acquisition) : accepter une tâche
 * partagée n'est plus gated par le Premium.
 */
interface InboxMenuProps {
  /**
   * Ancre externe (avatar du menu compte, mig. 270 lot 2) : pas de bouton
   * propre, l'ouverture est pilotée par `open` / `onOpenChange` et la bulle
   * s'ouvre à droite de l'ancre, alignée sur son bas. Sur mobile, la feuille
   * du bas reste la même.
   */
  anchorRef?: React.RefObject<HTMLElement | null>;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

type PopoverPos = { top?: number; right?: number; left?: number; bottom?: number };

const InboxMenu: React.FC<InboxMenuProps> = ({ anchorRef, open: openProp, onOpenChange }) => {
  const ov = useT('overlays');
  const { t: tTasks } = useT('tasks');
  const { user } = useAuth();
  // Flux unifié : sources, mutations et fenêtre d'annulation (`useInboxFeed`).
  const { feed, total: pendingTotal, respond } = useInboxFeed();
  // C-40 : sans `isLoading`, l'écran AFFIRMERAIT une absence qu'il ne connaît
  // pas encore (la valeur par défaut `[]` ressemble à un compte vide).
  const { data: friends = [], isLoading: loadingFriends } = useFriends();
  const removeFriendMutation = useRemoveFriend();

  const [tab, setTab] = useState<InboxTab>('all');
  // Date de la dernière ouverture : figée à l'ouverture, réécrite à la fermeture.
  const [seenAt, setSeenAt] = useState<number | null>(null);

  const controlled = anchorRef !== undefined;
  const [openState, setOpenState] = useState(false);
  const open = controlled ? !!openProp : openState;
  const setOpen = useCallback(
    (next: boolean | ((v: boolean) => boolean)) => {
      const value = typeof next === 'function' ? next(open) : next;
      if (controlled) onOpenChange?.(value);
      else setOpenState(value);
    },
    [controlled, open, onOpenChange],
  );
  const [showManageFriends, setShowManageFriends] = useState(false);
  const [friendToRemove, setFriendToRemove] = useState<{ id: string; name: string } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const isMobile = useIsMobile();
  const [popoverPos, setPopoverPos] = useState<PopoverPos | null>(null);


  // Aperçu de l'impact d'une suppression d'ami (calcul partagé avec le profil
  // d'un ami, `useFriendTaskLinks`) : il perdra l'accès aux unes, moi aux autres.
  const friendLinks = useFriendTaskLinks(friendToRemove?.id ?? null);
  const removalPreview = {
    ownedShared: friendLinks.ownedShared.map((t) => t.name),
    received: friendLinks.received.map((t) => t.name),
  };

  // Mesure la position viewport du trigger → popover en position:fixed.
  useLayoutEffect(() => {
    if (!open) { setPopoverPos(null); return; }
    const measure = () => {
      // Mobile : feuille du bas, aucune ancre à mesurer (la feuille « Plus »
      // ouvre la boîte sans avatar à l'écran).
      if (isMobile) { setPopoverPos({}); return; }
      const el = anchorRef?.current ?? triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      // Avatar en bas de la barre latérale : la bulle part à sa droite et
      // monte depuis son bas. Bouton de l'Aperçu : sous le bouton, bord droit.
      setPopoverPos(anchorRef
        ? { left: r.right + 8, bottom: Math.max(8, window.innerHeight - r.bottom) }
        : { top: r.bottom + 8, right: window.innerWidth - r.right });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open, anchorRef, isMobile]);

  // Ferme au clic en dehors + ESC.
  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      // Le dialog de confirmation (portal séparé) gère ses propres clics : ne pas
      // fermer la boîte de réception tant qu'il est ouvert.
      if (friendToRemove) return;
      const t = e.target as Node;
      // « Annuler » vit dans un toast, hors de la bulle : y cliquer ne la ferme pas.
      if (t instanceof Element && t.closest('[data-sonner-toaster]')) return;
      const anchor = anchorRef?.current ?? triggerRef.current;
      if (!anchor?.contains(t) && !popoverRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // ESC ferme d'abord le dialog de confirmation, sinon la boîte de réception.
      if (friendToRemove) setFriendToRemove(null);
      else setOpen(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, friendToRemove, anchorRef, setOpen]);

  // Réinitialise les sous-vues à la fermeture ; « Nouveau » se compte depuis
  // la dernière ouverture : lu à l'ouverture, réécrit à la fermeture.
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open && !wasOpen.current) setSeenAt(readSeenAt(user?.id));
    if (!open && wasOpen.current) writeSeenAt(user?.id, Date.now());
    wasOpen.current = open;
    if (!open) {
      setShowManageFriends(false);
      setFriendToRemove(null);
      setTab('all');
    }
  }, [open, user?.id]);

  // Un onglet vidé par les réponses retombe sur « Tout ».
  const activeTab: InboxTab = tab !== 'all' && !feed.some((i) => i.source === tab) ? 'all' : tab;
  const visible = activeTab === 'all' ? feed : feed.filter((i) => i.source === activeTab);

  const markAllRead = () => {
    const now = Date.now();
    writeSeenAt(user?.id, now);
    setSeenAt(now);
  };

  const confirmRemoveFriend = () => {
    if (!friendToRemove) return;
    const { id, name } = friendToRemove;
    removeFriendMutation.mutate(id, {
      onSuccess: () => toast.success(ov.t('inbox.removedFriend', { name })),
    });
    setFriendToRemove(null);
  };

  // ── Popover ────────────────────────────────────────────────────────────
  const popoverInner = (
    <>
      <InboxHeader
        managing={showManageFriends}
        friendsCount={friends.length}
        hasItems={feed.length > 0}
        onBack={() => setShowManageFriends(false)}
        onManage={() => setShowManageFriends(true)}
        onMarkAllRead={markAllRead}
      />
      {!showManageFriends && feed.length > 0 && <InboxTabs feed={feed} tab={activeTab} onChange={setTab} />}

      <div className="max-h-[60vh] max-md:max-h-[70vh] overflow-y-auto">
        {showManageFriends ? (
          <>
            {/* Ajout compris tant que le Profil est masqué. */}
            <InboxAddFriend />
            <InboxFriendsList
              friends={friends}
              loading={loadingFriends}
              removing={removeFriendMutation.isPending}
              onRemove={setFriendToRemove}
            />
          </>
        ) : feed.length === 0 ? (
          <InboxEmpty />
        ) : (
          <InboxFeed items={visible} seenAt={seenAt} onRespond={respond} onNavigate={() => setOpen(false)} />
        )}
      </div>

      {/* Mobile (maquette 351) : la gestion des amis (et leur ajout) en pied. */}
      {!showManageFriends && (
        <div className="md:hidden px-3 py-2.5 border-t border-[rgb(var(--color-border))] text-label">
          <button type="button" onClick={() => setShowManageFriends(true)} className="min-h-touch px-1 text-[rgb(var(--color-text-secondary))]">
            {ov.t('inbox.manageFriends')}
          </button>
        </div>
      )}
    </>
  );

  const popoverContent = (
    <AnimatePresence>
      {open && popoverPos && (
        <motion.div
          ref={popoverRef}
          initial={isMobile ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -8 }}
          animate={isMobile ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
          exit={isMobile ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: -8 }}
          transition={{ duration: 0.12 }}
          // Maquette 345 : sur mobile, une feuille du bas, plus un panneau collé
          // sous l'en-tête. La position vient du style, jamais d'une animation
          // de transform (mouvement réduit : cf. components/CLAUDE.md).
          style={isMobile
            ? { position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 9999, paddingBottom: 'env(safe-area-inset-bottom)' }
            : { position: 'fixed', ...popoverPos, zIndex: 9999 }}
          className={isMobile
            ? 'w-full bg-[rgb(var(--color-background))] rounded-t-3xl shadow-2xl border-t border-[rgb(var(--color-border))] overflow-hidden'
            : 'w-[25rem] max-w-[calc(100vw-24px)] bg-[rgb(var(--color-background))] rounded-2xl shadow-md border border-[rgb(var(--color-border))] overflow-hidden'}
          role="dialog"
          aria-label={tTasks('inbox.label')}
        >
          {popoverInner}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      {/* Sans bordure ni fond — même traitement que son homologue
          `TasksInboxMenu` (variant mobile) : un `TouchTarget` transparent,
          l'icône seule porte le déclencheur. */}
      {!controlled && (
      <TouchTarget
        ref={triggerRef}
        onClick={() => setOpen((v) => !v)}
        className="relative"
        aria-label={pendingTotal > 0 ? tTasks('inbox.withCount', { count: pendingTotal }) : tTasks('inbox.label')}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Inbox size={20} aria-hidden="true" />
        {pendingTotal > 0 && (
          <span
            className="absolute top-1.5 right-1.5 min-w-[16px] h-[16px] px-1 rounded-full bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] text-caption font-bold flex items-center justify-center shadow-sm ring-2 ring-[rgb(var(--color-background))]"
            aria-hidden="true"
          >
            {pendingTotal > 9 ? '9+' : pendingTotal}
          </span>
        )}
      </TouchTarget>
      )}
      {typeof document !== 'undefined' && createPortal(popoverContent, document.body)}
      {typeof document !== 'undefined' &&
        createPortal(
          <RemoveFriendConfirm
            open={friendToRemove !== null}
            friendName={friendToRemove?.name}
            ownedSharedTasks={removalPreview.ownedShared}
            receivedSharedTasks={removalPreview.received}
            onCancel={() => setFriendToRemove(null)}
            onConfirm={confirmRemoveFriend}
          />,
          document.body
        )}
    </>
  );
};

export default InboxMenu;
