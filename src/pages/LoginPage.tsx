import { useNavigate, useSearchParams } from 'react-router';
import { postAuthRoute } from '@/lib/safe-redirect';
import { useSeoMeta } from '@/lib/useSeoMeta';
import AuthForm from '@/components/AuthForm';
import AuthShell from '@/components/auth/AuthShell';
import { AUTH_ESPACE_PARAM, useAuthEspace } from '@/components/auth/auth-espace';
import { useT } from '@/i18n/useT';

const LoginPage = () => {
  // Les titres et descriptions vivent DEJA dans `seo.json` : le prerendu les
  // lit depuis ce catalogue, la page les recopiait a cote. Deux sources pour
  // la meme balise, c'est une occasion de les laisser diverger.
  const { t: tSeo } = useT('seo');
  useSeoMeta({
    title: tSeo('login.title'),
    description: tSeo('login.description'),
    canonical: 'https://thecosmo.app/login',
  });
  const navigate = useNavigate();
  // Retour demandé par `?redirect=` (invitation d'entreprise notamment). Le
  // paramètre existait déjà dans les liens mais n'était lu nulle part : on
  // atterrissait sur le tableau de bord et le jeton d'invitation, à usage
  // unique, restait non consommé (risque R-04). `postAuthRoute` refuse toute
  // valeur qui pourrait sortir de l'origine.
  const [searchParams] = useSearchParams();
  const redirectTo = postAuthRoute(searchParams.get('redirect'));
  // Basculer vers l'inscription ne doit pas perdre le retour : sinon le lien
  // « créer un compte » repart sans le jeton d'invitation.
  // L'espace (palette) suit lui aussi le passage connexion <-> inscription.
  const espace = useAuthEspace();
  const switchParams = new URLSearchParams();
  if (redirectTo !== '/dashboard') switchParams.set('redirect', redirectTo);
  if (espace === 'entreprise') switchParams.set(AUTH_ESPACE_PARAM, espace);
  const redirectQuery = switchParams.size ? `?${switchParams.toString()}` : '';

  return (
    <AuthShell espace={espace} variant="page">
      <AuthForm
        mode="login"
        headingAs="h1"
        onSwitchMode={(m) => navigate(`${m === 'register' ? '/signup' : '/login'}${redirectQuery}`)}
        onSuccess={() => navigate(redirectTo, { replace: true })}
      />
    </AuthShell>
  );
};

export default LoginPage;
