// ═══════════════════════════════════════════════════════════════════
// Fenêtre « Signaler » d'un profil `@pseudo` (mig. 269, maquette 400).
//
// Comptes connectés seulement (la page ne montre le bouton qu'à eux). Un
// motif à choisir, rien à écrire. Le serveur limite (5 par jour, un ouvert
// par cible) et alerte la console admin et Discord ; Axel masque à la main.
// ═══════════════════════════════════════════════════════════════════
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import { useReportProfile, type ProfileReportReason } from '@/modules/profile';

const REASONS: ProfileReportReason[] = ['offensive', 'impersonation', 'spam', 'other'];

interface ReportProfileDialogProps {
  open: boolean;
  username: string;
  onOpenChange: (open: boolean) => void;
}

const ReportProfileDialog: React.FC<ReportProfileDialogProps> = ({ open, username, onOpenChange }) => {
  const { t } = useT('profile');
  const [reason, setReason] = useState<ProfileReportReason | null>(null);
  const report = useReportProfile();

  const close = (next: boolean) => {
    if (!next) setReason(null);
    onOpenChange(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason) return;
    report.mutate(
      { username, reason },
      {
        onSuccess: () => { toast.success(t('report.sent')); close(false); },
        onError: (err) => toast.error(normalizeApiError(err).message),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{t('report.title', { username })}</DialogTitle>
            <DialogDescription>{t('report.body')}</DialogDescription>
          </DialogHeader>
          <fieldset className="mt-4 space-y-1">
            <legend className="sr-only">{t('report.reasonLabel')}</legend>
            {REASONS.map((r) => (
              <label
                key={r}
                className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm cursor-pointer text-[rgb(var(--color-text-primary))] hover:bg-[rgb(var(--color-hover))]"
              >
                <input
                  type="radio"
                  name="report-reason"
                  value={r}
                  checked={reason === r}
                  onChange={() => setReason(r)}
                  className="h-4 w-4 accent-[rgb(var(--color-accent-solid))]"
                />
                {t(`report.reason.${r}`)}
              </label>
            ))}
          </fieldset>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => close(false)}>{t('report.cancel')}</Button>
            <Button type="submit" disabled={!reason || report.isPending}>{t('report.submit')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default ReportProfileDialog;
