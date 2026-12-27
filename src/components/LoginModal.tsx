import React from 'react';
import { X } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useLocation, useNavigate } from 'react-router';
import { trackFromPathname } from '@/pages/landing/use-landing-track';
import { useLocale } from '@/i18n/store';
import { Button } from '@/components/ui/button';
import { useBottomSheet } from '@/hooks/use-bottom-sheet';
import { useSheetMotion } from '@/components/mobile/mobile-motion';
import AuthForm from '@/components/AuthForm';
import { useT } from '@/i18n/useT';
import type { AccountType } from '@/modules/auth/AuthContext';
import { useModalA11y } from '@/hooks/use-modal-a11y';
import AuthShell from '@/components/auth/AuthShell';
import { authScopeClass, type AuthEspace } from '@/components/auth/auth-espace';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: 'login' | 'register';
  onSwitchMode: (mode: 'login' | 'register') => void;
  /** Palette forcée ; par défaut, celle du parcours de la landing sous-jacente (perso = clair, entreprise = sombre). */
  espace?: AuthEspace;
}

const LoginModal: React.FC<LoginModalProps> = ({ isOpen, onClose, mode, onSwitchMode, espace: forcedEspace }) => {
  const { t } = useT('common');
  const { sheetRef, handleBarWidth, sheetDragProps } = useBottomSheet(onClose);
  // Mouvement de feuille : en `prefers-reduced-motion`, un `initial: { y: '100%' }`
  // écrit à la main RESTE appliqué — le modal s'ouvrait hors écran (CLAUDE.md § Animations).
  const sheetMotion = useSheetMotion();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const locale = useLocale();
  const espace: AuthEspace = forcedEspace ?? trackFromPathname(pathname, locale);

  const handleSuccess = (accountType?: AccountType) => {
    onClose();
    const dest = accountType === 'business' ? '/entreprise/onboarding' : '/dashboard';
    // setTimeout 0 : laisse React commiter setUser() (loginDemo) avant que
    // ProtectedRoute vérifie isAuthenticated.
    setTimeout(() => navigate(dest), 0);
  };

  // C-53 — piege de focus, restitution du focus au declencheur, Echap et
  // semantique ARIA. Cette surface n'en portait aucune.
  const { ref: modalA11yRef, dialogProps: modalA11yProps } = useModalA11y<HTMLDivElement>({
    open: isOpen,
    onClose: onClose,
    label: t('auth.modalAria'),
  });
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          ref={modalA11yRef}
          {...modalA11yProps}
          className="fixed inset-0 bg-black/40 backdrop-blur-md z-[9999] flex items-end sm:items-center justify-center sm:p-4"
          onClick={onClose}
        >
          <motion.div
            ref={sheetRef}
            {...sheetDragProps}
            {...sheetMotion}
            data-scroll-area
            className={`${authScopeClass(espace)} bg-[rgb(var(--color-surface))] border-t sm:border border-[rgb(var(--color-border))] rounded-t-[28px] sm:rounded-3xl w-full sm:max-w-[33.6rem] md:max-w-4xl relative shadow-[0_-12px_40px_rgba(0,0,0,0.4)] sm:shadow-2xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto`}
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden absolute inset-x-0 top-2 z-10 flex justify-center">
              <motion.div style={{ width: handleBarWidth }} className="h-[5px] rounded-full bg-slate-600/80" />
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label={t('actions.close')}
              className="absolute top-4 right-4 z-10 text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-primary))] transition-colors"
            >
              <X size={24} aria-hidden="true" />
            </Button>

            <AuthShell espace={espace} variant="modal">
              <AuthForm
                mode={mode}
                onSwitchMode={onSwitchMode}
                onSuccess={handleSuccess}
                headingAs="h2"
                defaultAccountType={espace === 'entreprise' ? 'business' : 'personal'}
              />
            </AuthShell>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default LoginModal;
