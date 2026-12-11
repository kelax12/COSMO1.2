// ═══════════════════════════════════════════════════════════════════
// Confirmation de déconnexion du menu compte et de la feuille « Plus »
// (mig. 269, lot 2). Même boîte et mêmes textes que celle des Paramètres
// (`useAccountActions.confirmLogout`), en `common` : la page Paramètres et
// son catalogue ne se chargent pas pour une déconnexion. En démo, « Quitter
// la démo ».
// ═══════════════════════════════════════════════════════════════════
import React from 'react';
import { useNavigate } from 'react-router';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useT } from '@/i18n/useT';
import { toast } from '@/lib/toast';
import { useAuth } from '@/modules/auth/AuthContext';

interface LogoutConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const LogoutConfirmDialog: React.FC<LogoutConfirmDialogProps> = ({ open, onOpenChange }) => {
  const { t } = useT('common');
  const { logout, isDemo } = useAuth();
  const navigate = useNavigate();

  const confirm = async () => {
    onOpenChange(false);
    await logout();
    if (!isDemo) toast.success(t('nav.account.logoutSuccess'));
    navigate('/');
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] rounded-2xl text-[rgb(var(--color-text-primary))] shadow-xl">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-xl font-bold">
            {isDemo ? t('nav.account.quitDemoTitle') : t('nav.account.logoutTitle')}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-[rgb(var(--color-text-secondary))] text-sm leading-relaxed">
            {isDemo ? t('nav.account.quitDemoBody') : t('nav.account.logoutBody')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          <AlertDialogCancel className="rounded-xl border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] hover:bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-primary))] font-semibold text-sm">
            {t('actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={() => void confirm()}
            className="rounded-xl font-semibold text-sm bg-red-500 hover:bg-red-600 text-white"
          >
            {t('nav.account.confirm')}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
};

export default LogoutConfirmDialog;
