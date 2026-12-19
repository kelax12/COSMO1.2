import { useNavigate, useSearchParams } from 'react-router';
import { postAuthRoute, safeRedirectPath } from '@/lib/safe-redirect';
import { useSeoMeta } from '@/lib/useSeoMeta';
import AuthForm from '@/components/AuthForm';
import AuthShell from '@/components/auth/AuthShell';
import { AUTH_ESPACE_PARAM, useAuthEspace } from '@/components/auth/auth-espace';
import { useT } from '@/i18n/useT';

const SignupPage = () => {
  // Les titres et descriptions vivent DEJA dans `seo.json` : le prerendu les
  // lit depuis ce catalogue, la page les recopiait a cote. Deux sources pour
  // la meme balise, c'est une occasion de les laisser diverger.
  const { t: tSeo } = useT('seo');
  useSeoMeta({
    title: tSeo('signup.title'),
    description: tSeo('signup.description'),
    canonical: 'https://thecosmo.app/signup',
  });
  const navigate = useNavigate();
  // Idem `LoginPage` : on honore `?redirect=` s'il est interne. Le repli
  // dépend du type de compte, l'onboarding entreprise restant la bonne
  // destination par défaut d'une inscription professionnelle.
  const [searchParams] = useSearchParams();
  const requestedRedirect = searchParams.get('redirect');
  // Basculer vers la connexion ne doit pas perdre le retour demandé.
  const safeRedirect = safeRedirectPath(requestedRedirect);
  // L'espace (palette) suit lui aussi le passage connexion <-> inscription.
  const espace = useAuthEspace();
  const switchParams = new URLSearchParams();
  if (safeRedirect) switchParams.set('redirect', safeRedirect);
  if (espace === 'entreprise') switchParams.set(AUTH_ESPACE_PARAM, espace);
  const redirectQuery = switchParams.size ? `?${switchParams.toString()}` : '';

  return (
    <AuthShell espace={espace} variant="page">
      <AuthForm
        mode="register"
        defaultAccountType={espace === 'entreprise' ? 'business' : 'personal'}
        headingAs="h1"
        onSwitchMode={(m) => navigate(`${m === 'register' ? '/signup' : '/login'}${redirectQuery}`)}
        onSuccess={(accountType) =>
          navigate(
            postAuthRoute(
              requestedRedirect,
              accountType === 'business' ? '/entreprise/onboarding' : '/dashboard',
            ),
            { replace: true },
          )
        }
      />
    </AuthShell>
  );
};

export default SignupPage;
