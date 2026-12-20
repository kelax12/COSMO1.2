import React from 'react';
import { Link } from 'react-router';
import { motion, useReducedMotion } from 'framer-motion';
import Logo from '@/components/Logo';
import { useT } from '@/i18n/useT';
import { authScopeClass, type AuthEspace } from '@/components/auth/auth-espace';

interface AuthShellProps {
  espace: AuthEspace;
  /** `page` : plein écran (/login, /signup). `modal` : contenu de la modale de la landing. */
  variant: 'page' | 'modal';
  children: React.ReactNode;
}

/**
 * Coque des écrans d'authentification : panneau d'accroche à gauche (desktop
 * seulement), formulaire à droite. La palette vient de l'espace, jamais du
 * thème de l'app.
 */
const AuthShell: React.FC<AuthShellProps> = ({ espace, variant, children }) => {
  const { t } = useT('common');
  const reduce = useReducedMotion() ?? false;
  const enterprise = espace === 'entreprise';
  const title = t(enterprise ? 'auth.shell.entrepriseTitle' : 'auth.shell.persoTitle');
  const subtitle = t(enterprise ? 'auth.shell.entrepriseSubtitle' : 'auth.shell.persoSubtitle');

  // Fondu montant en cascade ; en mouvement réduit, aucun transform (un `initial`
  // de transform resterait appliqué, cf. src/components/CLAUDE.md).
  const rise = (delay: number) =>
    reduce
      ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.2 } }
      : {
          initial: { opacity: 0, y: 12 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] as const },
        };

  const panel = (
    <div
      className="relative hidden md:flex flex-col justify-between overflow-hidden p-8 lg:p-10"
      style={{ backgroundColor: 'rgb(var(--auth-panel))' }}
    >
      {/* Halo qui respire lentement derrière l'accroche. */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -left-24 -bottom-24 h-80 w-80 rounded-full blur-3xl"
        style={{ backgroundColor: 'rgb(var(--auth-glow) / 0.35)' }}
        animate={reduce ? undefined : { scale: [1, 1.15, 1], opacity: [0.7, 1, 0.7] }}
        transition={reduce ? undefined : { duration: 8, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 top-10 h-56 w-56 rounded-full blur-3xl"
        style={{ backgroundColor: 'rgb(var(--auth-glow) / 0.18)' }}
        animate={reduce ? undefined : { y: [0, 18, 0] }}
        transition={reduce ? undefined : { duration: 10, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div {...rise(0)} className="relative">
        <Link to="/" aria-label={t('auth.backHome')} className="inline-block">
          <Logo showText />
        </Link>
      </motion.div>
      <div className="relative">
        <motion.p
          {...rise(0.08)}
          className="text-3xl lg:text-4xl font-semibold leading-tight tracking-tight text-[rgb(var(--color-text-primary))]"
        >
          {title}
        </motion.p>
        <motion.p {...rise(0.16)} className="mt-3 text-sm lg:text-base text-[rgb(var(--color-text-secondary))]">
          {subtitle}
        </motion.p>
      </div>
      <div aria-hidden="true" />
    </div>
  );

  if (variant === 'modal') {
    return (
      <div className={`${authScopeClass(espace)} grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] bg-[rgb(var(--color-surface))]`}>
        {panel}
        <div className="p-6 sm:px-8 sm:py-7">{children}</div>
      </div>
    );
  }

  return (
    <main
      className={`${authScopeClass(espace)} min-h-[100dvh] flex items-center justify-center p-4 md:p-8 max-md:items-start max-md:px-6 max-md:pt-6`}
      style={{ backgroundColor: 'rgb(var(--color-background))' }}
    >
      <motion.div
        {...(reduce
          ? { initial: { opacity: 0 }, animate: { opacity: 1 } }
          : { initial: { opacity: 0, scale: 0.98 }, animate: { opacity: 1, scale: 1 } })}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-5xl grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] overflow-hidden rounded-3xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] shadow-2xl max-md:border-0 max-md:shadow-none max-md:bg-transparent max-md:rounded-none"
      >
        {panel}
        <div className="flex flex-col justify-center p-8 lg:p-12 max-md:p-0">
          {/* Mobile : logo réduit en tête (maquettes 355 et 356), le panneau étant masqué. */}
          <Link to="/" aria-label={t('auth.backHome')} className="md:hidden mb-6 self-start scale-90 origin-left">
            <Logo showText />
          </Link>
          <div className="w-full max-w-md mx-auto">{children}</div>
        </div>
      </motion.div>
    </main>
  );
};

export default AuthShell;
