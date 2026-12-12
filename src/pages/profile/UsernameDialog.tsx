// ═══════════════════════════════════════════════════════════════════
// « Choisis ton pseudo » (mig. 270, maquette 389, sans sous-texte).
//
// Compte existant sans pseudo, à la première ouverture de son profil ;
// préremplie par `suggest_my_username`. Un nouveau compte a déjà le sien
// (trigger de création), il ne la voit jamais.
// ═══════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { usernameProblem, useUpdateMyProfile, useUsernameSuggestion } from '@/modules/profile';

interface UsernameDialogProps {
  open: boolean;
  onDone: () => void;
}

const UsernameDialog: React.FC<UsernameDialogProps> = ({ open, onDone }) => {
  const { t } = useT('profile');
  const { data: suggestion } = useUsernameSuggestion({ enabled: open });
  const update = useUpdateMyProfile();
  const [value, setValue] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  useEffect(() => {
    if (suggestion && !value) setValue(suggestion);
  }, [suggestion, value]);

  const problem = usernameProblem(value);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (problem) return;
    setServerError(null);
    update.mutate(
      { username: value },
      { onSuccess: onDone, onError: (err) => setServerError(normalizeApiError(err).message) },
    );
  };

  // Pas de fermeture sans pseudo : le profil en a besoin pour exister.
  return (
    <Dialog open={open}>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="sm:max-w-sm" onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()}>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{t('username.title')}</DialogTitle>
          </DialogHeader>
          <div className="mt-4 flex items-center rounded-md border border-[rgb(var(--color-border))] bg-[rgb(var(--color-background))] focus-within:ring-2 focus-within:ring-[rgb(var(--color-accent))]">
            <span className="pl-3 text-sm text-[rgb(var(--color-text-muted))]" aria-hidden="true">@</span>
            <input
              value={value}
              onChange={(e) => { setValue(e.target.value.toLowerCase().replace(/^@/, '')); setServerError(null); }}
              maxLength={20}
              autoFocus
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              aria-label={t('edit.username')}
              aria-invalid={!!problem || !!serverError}
              className="w-full bg-transparent px-1 py-2.5 text-sm outline-none"
            />
          </div>
          <p className="mt-1.5 min-h-[1rem] text-xs text-[rgb(var(--color-error))]" role="alert">
            {serverError ?? (value && problem ? t(`username.${problem}`) : '')}
          </p>
          <DialogFooter className="mt-3">
            <Button type="submit" disabled={!!problem || update.isPending}>{t('username.confirm')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default UsernameDialog;
