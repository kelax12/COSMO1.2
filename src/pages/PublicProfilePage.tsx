// ═══════════════════════════════════════════════════════════════════
// Page publique `thecosmo.app/@pseudo` (mig. 269, lot 6, maquettes 397, 398).
//
// Consultation seule, connecté ou non. `get_profile` décide de tout :
// - visiteur, interrupteur ON : ce qui est Public, page indexée même vide ;
// - visiteur, interrupteur OFF : nom et avatar, « profil privé », `noindex` ;
// - ami connecté : en plus, ce qui est réglé en Amis ;
// - profil masqué par l'admin ou pseudo inconnu : `null`, page introuvable.
// La fonction `api/profile-page.ts` pose les mêmes balises côté serveur pour
// les robots qui n'exécutent pas le JavaScript.
// Pied de page discret « Fait avec Cosmo », sans bouton d'inscription.
// « Signaler » : comptes connectés seulement, jamais sur son propre profil.
// ═══════════════════════════════════════════════════════════════════
import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import Logo from '@/components/Logo';
import MemberAvatar from '@/components/organization/MemberAvatar';
import { useT } from '@/i18n/useT';
import { useAuth } from '@/modules/auth/AuthContext';
import { USERNAME_RE, useProfile } from '@/modules/profile';
import NotFoundPage from './NotFoundPage';
import ProfileShowcase from './profile/ProfileShowcase';
import ReportProfileDialog from './profile/ReportProfileDialog';
import WorkTimeGrid from './profile/WorkTimeGrid';

const MADE_WITH_URL = '/?utm_source=profil&utm_medium=pseudo';

function setRobots(content: string) {
  let el = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
  if (!el) {
    el = document.createElement('meta');
    el.name = 'robots';
    document.head.appendChild(el);
  }
  el.content = content;
}

/** `/:handle` n'accepte que `@pseudo` : le reste est une page introuvable. */
const PublicProfilePage: React.FC = () => {
  const { handle = '' } = useParams<{ handle: string }>();
  const username = handle.startsWith('@') ? handle.slice(1).toLowerCase() : null;
  if (!username || !USERNAME_RE.test(username)) return <NotFoundPage />;
  return <PublicProfileView username={username} />;
};

const PublicProfileView: React.FC<{ username: string }> = ({ username }) => {
  const { t } = useT('profile');
  const { isAuthenticated } = useAuth();
  const { data: profile, isLoading } = useProfile({ username });
  const [reportOpen, setReportOpen] = useState(false);

  const indexable = profile?.indexable === true;
  useEffect(() => {
    const previous = document.querySelector<HTMLMetaElement>('meta[name="robots"]')?.content ?? null;
    setRobots(indexable ? 'index, follow' : 'noindex, follow');
    return () => setRobots(previous ?? 'index, follow');
  }, [indexable]);

  const name = profile?.displayName ?? `@${username}`;
  useEffect(() => {
    if (profile) document.title = `${name} (@${username}) · Cosmo`;
  }, [profile, name, username]);

  if (!isLoading && !profile) return <NotFoundPage />;

  return (
    <div className="min-h-screen bg-[rgb(var(--color-background))]">
      <div className="mx-auto max-w-4xl space-y-6 p-4 sm:p-8">
        <header className="flex items-center justify-between">
          <Link to={MADE_WITH_URL} aria-label="Cosmo"><Logo /></Link>
          {profile?.isOwner && (
            <Link to="/profile" className="text-sm font-medium text-[rgb(var(--color-accent))] hover:underline">
              {t('public.editOwn')}
            </Link>
          )}
        </header>

        {isLoading || !profile ? (
          <p className="text-sm text-[rgb(var(--color-text-muted))] py-8 text-center">{t('page.loading')}</p>
        ) : (
          <main className="space-y-6" data-testid="public-profile">
            <div className="flex items-center gap-4">
              <MemberAvatar avatar={profile.avatarUrl ?? undefined} name={name} colorKey={profile.id ?? username} size={72} />
              <div className="min-w-0 flex-1">
                <h1 className="text-2xl font-bold text-[rgb(var(--color-text-primary))] truncate">{name}</h1>
                <p className="text-sm text-[rgb(var(--color-text-secondary))] truncate">@{username}</p>
              </div>
            </div>

            {profile.isPrivate ? (
              <p className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-6 text-center text-sm text-[rgb(var(--color-text-secondary))]">
                {t('public.private')}
              </p>
            ) : (
              <>
                {profile.workTime && <WorkTimeGrid workTime={profile.workTime} />}
                <ProfileShowcase profile={profile} />
              </>
            )}
          </main>
        )}

        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-[rgb(var(--color-border))] pt-6 text-xs text-[rgb(var(--color-text-muted))]">
          <Link to={MADE_WITH_URL} className="hover:underline">{t('public.madeWith')}</Link>
          {isAuthenticated && profile && !profile.isOwner && (
            <button type="button" onClick={() => setReportOpen(true)} className="hover:underline">
              {t('public.report')}
            </button>
          )}
        </footer>
      </div>

      {isAuthenticated && profile && !profile.isOwner && (
        <ReportProfileDialog open={reportOpen} username={username} onOpenChange={setReportOpen} />
      )}
    </div>
  );
};

export default PublicProfilePage;
