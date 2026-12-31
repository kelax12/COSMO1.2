// Ajout d'un ami par pseudo (`@nom` ou un mot sans `@`) ou par adresse e-mail.
// Partagé par Profil > Amis et par « Mes amis » de la boîte de réception, qui
// le montre tant que la page Profil est masquée (`PROFILE_ENABLED`).
import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useT } from '@/i18n/useT';
import { normalizeApiError } from '@/lib/normalizeApiError';
import { toast } from '@/lib/toast';
import { PROFILE_ENABLED } from '@/lib/profile-flag';
import { useSendFriendRequest } from '@/modules/friends';
import { useSendFriendRequestByUsername } from '@/modules/profile';

/** `@nom` ou un mot sans `@` = pseudo ; sinon une adresse e-mail. */
function parseFriendTarget(raw: string): { email: string } | { username: string } | null {
  const v = raw.trim();
  if (!v) return null;
  if (v.startsWith('@')) return v.length > 1 ? { username: v.slice(1) } : null;
  return v.includes('@') ? { email: v } : { username: v };
}

/** Libellés fournis par l'appelant : chacun passe ceux d'un namespace déjà chargé. */
export interface AddFriendLabels {
  placeholder: string;
  label: string;
  submit: string;
  sent: string;
}

const AddFriendForm: React.FC<{ labels: AddFriendLabels; className?: string }> = ({ labels, className = '' }) => {
  const [value, setValue] = useState('');
  const byEmail = useSendFriendRequest();
  const byUsername = useSendFriendRequestByUsername();
  const pending = byEmail.isPending || byUsername.isPending;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFriendTarget(value);
    if (!target) return;
    if ('email' in target) {
      // Le hook annonce lui-même le succès et l'échec (module friends).
      byEmail.mutate({ email: target.email }, { onSuccess: () => setValue('') });
    } else {
      byUsername.mutate(target.username, {
        onSuccess: () => { toast.success(labels.sent); setValue(''); },
        onError: (err) => toast.error(normalizeApiError(err).message),
      });
    }
  };

  return (
    <form onSubmit={submit} className={`flex gap-2 ${className}`}>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={labels.placeholder}
        aria-label={labels.label}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-background))] text-sm text-[rgb(var(--color-text-primary))] outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))]"
      />
      <Button type="submit" className="bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))] hover:bg-[rgb(var(--color-accent-solid-hover))]" disabled={!parseFriendTarget(value) || pending}>{labels.submit}</Button>
    </form>
  );
};

/** « Mes amis » de la boîte de réception : l'ajout, seulement tant que Profil > Amis est masqué. */
export const InboxAddFriend: React.FC = () => {
  const { t } = useT('overlays');
  if (PROFILE_ENABLED) return null;
  return (
    <AddFriendForm
      className="px-4 py-3 border-b border-[rgb(var(--color-border))] max-md:px-0 max-md:pb-4 max-md:[&>button]:h-12 max-md:[&>button]:rounded-full max-md:[&>button]:px-5 max-md:[&>input]:h-12 max-md:[&>input]:!rounded-full max-md:[&>input]:px-4"
      labels={{
        placeholder: t('inbox.addFriendPlaceholder'),
        label: t('inbox.addFriendLabel'),
        submit: t('inbox.addFriendSend'),
        sent: t('inbox.addFriendSent'),
      }}
    />
  );
};

export default AddFriendForm;
