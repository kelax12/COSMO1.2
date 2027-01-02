import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Cookie, X, ShieldCheck } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useT } from '@/i18n/useT';
import { useSlideUpEntrance } from '@/lib/motion-safe';
import { OVER_DIALOG_CLASS, overDialogProps } from '@/lib/over-dialog';
import {
  readConsent,
  setConsent as persistConsent,
  stampLegacyConsent,
  subscribeConsentReview,
  type CookieConsent,
} from '@/lib/cookie-consent';
import { clearAttributionTraces, persistPendingFirstTouch } from '@/lib/attribution';
import { clearDemoMetricsTraces } from '@/lib/demo-metrics';
import { clearDemoEngagementTraces } from '@/lib/demo-engagement';
import { useLocalizedPath } from '@/i18n/useLocalizedPath';

const CookieBanner: React.FC = () => {
  const { t } = useT('common');
  // Slugs localisés : un `to=` en dur rend une 404 hors du français (voir
  // `useLocalizedPath`). C'est le seul chemin vers les pages contractuelles.
  const localizedPath = useLocalizedPath();
  const [consent, setConsent] = useState<CookieConsent>(null);
  const [visible, setVisible] = useState(false);
  // Réouverture demandée par « Gérer les cookies » (RGPD art. 7.3) : le bandeau
  // revient alors même si une réponse existe déjà.
  const [reviewing, setReviewing] = useState(false);
  const entrance = useSlideUpEntrance();
  // Sur `/` (landing perso, BLANCHE), le bandeau ne suit
  // pas le thème du visiteur : en thème sombre il posait une carte noire sur
  // une page blanche. Les couleurs y sont écrites en clair, sans `dark:` (la
  // classe `.dark` reste posée sur `<html>`) ni `--color-accent-solid` (blanc
  // en thème `noir`), cf. `src/pages/landing/CLAUDE.md`. Aucune logique de
  // consentement ne change. Sans barre d'onglets mobile ici, il se pose en bas.
  const light = useLocation().pathname === '/';
  const pick = (onLanding: string, themed: string) => (light ? onLanding : themed);

  // ⚡ Le bandeau attend le PREMIER GESTE, plus un délai de 1,2 s après le montage.
  // Monté sans geste, il était l'élément LCP de `/en/` (5,9 à 6,0 s en CI le
  // son premier paragraphe dépasse le titre anglais de la copie
  // `#lp-hero`, et le couper ne tenait qu'à certaines largeurs. Chrome cesse de
  // mesurer le LCP au premier geste : affiché après lui, le bandeau ne peut plus
  // l'être, à aucune largeur. Sans geste, rien n'est déposé (`null` n'est pas une
  // acceptation). Pas de `scroll` : un défilement programmatique le déclencherait
  // sans geste (docs/PERFORMANCE.md, section).
  // Un geste RÉSOLU, jamais son début : `click`, `keydown`,
  // `wheel`, `touchmove`. Monté au `pointerdown` ou au `touchstart`, le bandeau
  // glissait sous le doigt AVANT le `click`, qui tombait alors sur lui : le
  // premier tap sur le CTA de la landing ne menait nulle part (e2e C-97, CPU ×4,
  // rouge sur trois essais). Un tap émet `click` après coup, un défilement
  // tactile `touchmove`, sans `click` derrière.
  useEffect(() => {
    const stored = readConsent();
    if (!stored) {
      const gestes = ['click', 'keydown', 'wheel', 'touchmove'] as const;
      const options: AddEventListenerOptions = { capture: true, passive: true };
      const montrer = () => {
        gestes.forEach((g) => window.removeEventListener(g, montrer, options));
        setVisible(true);
      };
      gestes.forEach((g) => window.addEventListener(g, montrer, options));
      return () => gestes.forEach((g) => window.removeEventListener(g, montrer, options));
    }
    stampLegacyConsent();
    setConsent(stored);
  }, []);

  useEffect(
    () =>
      subscribeConsentReview(() => {
        setReviewing(true);
        setVisible(true);
      }),
    [],
  );

  const handleAccept = () => {
    persistConsent('accepted');
    setConsent('accepted');
    setVisible(false);
    setReviewing(false);
    // Source d'acquisition lue dans l'URL à l'arrivée, gardée en mémoire tant
    // que la réponse n'était pas donnée (`attribution.ts`).
    persistPendingFirstTouch();
  };

  const handleRefuse = () => {
    const wasAccepted = readConsent() === 'accepted';
    persistConsent('refused');
    setConsent('refused');
    setVisible(false);
    setReviewing(false);
    // À CHAQUE refus, pas seulement au retrait : un identifiant de démo ou une
    // source d'acquisition posés avant, sans consentement, ne
    // doivent pas survivre au premier « Refuser ».
    try {
      clearAttributionTraces(window.localStorage);
      clearDemoMetricsTraces(window.localStorage);
      clearDemoEngagementTraces(window.localStorage);
    } catch { /* stockage indisponible */ }
    if (wasAccepted) {
      // RETRAIT d'un accord déjà donné. La mesure Vercel est peut-être déjà
      // chargée, et on ne décharge pas du JavaScript évalué : on recharge,
      // ce qui repart sans elle.
      window.location.reload();
      return;
    }
    // Rien à démonter : le script n'a jamais été injecté, faute de
    // consentement au démarrage. C'est tout l'intérêt de ne charger qu'après
    // acceptation plutôt que de charger puis regretter — on ne décharge pas
    // du JavaScript déjà évalué.
  };

  // Fermer sans choisir. À la PREMIÈRE question, c'est un refus (la croix ne
  // doit jamais valoir accord). En réouverture, c'est « ne rien changer » :
  // fermer le bandeau ne doit pas retirer, en silence, un accord existant.
  const handleDismiss = () => {
    if (reviewing && consent !== null) {
      setVisible(false);
      setReviewing(false);
      return;
    }
    handleRefuse();
  };

  if (consent !== null && !reviewing) return null;

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          aria-label={t('cookies.banner')}
          {...entrance}
          {...overDialogProps}
          transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className={`${OVER_DIALOG_CLASS} fixed ${pick('bottom-[calc(env(safe-area-inset-bottom)+16px)]', 'bottom-[calc(64px+env(safe-area-inset-bottom)+16px)]')} left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-sm z-[200]`}
        >
          {/* Card */}
          <div className={`rounded-2xl shadow-xl overflow-hidden border ${pick(
            'bg-white border-slate-200 shadow-slate-900/10',
            'bg-[rgb(var(--color-surface))] border-[rgb(var(--color-border))] shadow-gray-200/80 dark:shadow-black/40',
          )}`}>

            {/* Header */}
            <div className="flex items-center justify-between px-4 pt-4 pb-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0 ${pick('bg-blue-50', 'bg-blue-50 dark:bg-blue-900/40')}`}>
                  <Cookie size={16} className={pick('text-blue-600', 'text-blue-600 dark:text-blue-400')} aria-hidden="true" />
                </div>
                <span className={`text-[15px] font-semibold ${pick('text-slate-900', 'text-[rgb(var(--color-text-primary))]')}`}>
                  {t('cookies.title')}
                </span>
              </div>
              <button
                onClick={handleDismiss}
                className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors ${pick(
                  'bg-slate-100 text-slate-500 hover:text-slate-700',
                  'bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]',
                )}`}
                aria-label={t('actions.close')}
              >
                <X size={14} />
              </button>
            </div>

            {/* Separator */}
            <div className={`h-px mx-4 ${pick('bg-slate-200', 'bg-[rgb(var(--color-border))]')}`} />

            {/* Body */}
            <div className="px-4 pt-3 pb-4">
              {/* Trust badge */}
              <div className="flex items-center gap-2 mb-2.5">
                <ShieldCheck size={13} className="text-green-500 shrink-0" aria-hidden="true" />
                {/* A11y: text-green-600 (#16a34a) on white = 3.29:1 (WCAG AA fails).
                    text-green-700 (#15803d) = 4.78:1 → passes 4.5:1. */}
                <span className={`text-[11px] font-semibold uppercase tracking-wide ${pick('text-green-700', 'text-green-700 dark:text-green-400')}`}>
                  {t('cookies.noTracking')}
                </span>
              </div>

              {/* Ce texte est la surface de RECUEIL du consentement : il doit
                  décrire ce que « Accepter » déclenche, sinon le consentement
                  n'est pas éclairé (art. 82 loi I&L, art. 4.11 RGPD).
                  Il annonçait « uniquement des cookies strictement nécessaires »
                  alors qu'accepter charge Vercel Analytics et la mesure interne : la phrase décrivait le cas du REFUS et
                  la proposait comme description de l'acceptation.
                  Une clé = une phrase complète : l'ancienne version concaténait
                  trois fragments traduits, ce qui rend toute relecture juridique
                  impossible dans une autre langue. */}
              {/* ⚡ C-116 · DEUX paragraphes, pas un. Le bandeau apparaît 1,2 s après
                  le montage de React, quand la page prérendue est peinte depuis
                  longtemps ; d'un seul bloc, c'était le plus grand texte de l'écran
                  mobile, donc l'élément LCP de `/` et de `/guide/` (5 à 8 s en CI,
                  `Render Delay` pur) alors que le contenu était là vers 2 s. Le
                  texte ne change pas, ni l'ordre : ce que l'acceptation déclenche,
                  puis ce que le refus garde, avec le lien. */}
              <p className={`text-[13px] leading-relaxed ${pick('text-slate-600', 'text-[rgb(var(--color-text-muted))]')}`}>
                {t('cookies.body')}
              </p>
              <p className={`mt-1.5 text-[13px] leading-relaxed ${pick('text-slate-600', 'text-[rgb(var(--color-text-muted))]')}`}>
                {t('cookies.ifYouRefuse')}{' '}
                {/* A11y: links inside text blocks need a non-color affordance
                    (WCAG 1.4.1). underline is always on, not only :hover. */}
                <Link
                  to={localizedPath('privacy')}
                  className={`underline underline-offset-2 ${pick('text-blue-700', 'text-blue-700 dark:text-blue-300')}`}
                  onClick={handleDismiss}
                >
                  {t('cookies.learnMore')}
                </Link>.
              </p>
            </div>

            {/* Footer actions */}
            <div className="px-4 pb-4 flex gap-2">
              <button
                onClick={handleRefuse}
                className={`flex-1 h-11 rounded-xl text-[13px] font-semibold transition-colors active:scale-[0.97] transform-gpu ${pick(
                  'bg-slate-100 text-slate-700 hover:bg-slate-200',
                  'bg-[rgb(var(--color-hover))] text-[rgb(var(--color-text-secondary))] hover:bg-[rgb(var(--color-border))]',
                )}`}
              >
                {t('cookies.decline')}
              </button>
              <button
                onClick={handleAccept}
                className={`flex-1 h-11 rounded-xl text-[13px] font-semibold transition-colors active:scale-[0.97] transform-gpu shadow-sm shadow-blue-500/30 ${pick(
                  'bg-blue-600 hover:bg-blue-700 text-white',
                  'bg-[rgb(var(--color-accent-solid))] hover:bg-[rgb(var(--color-accent-solid-hover))] text-[rgb(var(--color-accent-solid-foreground))]',
                )}`}
              >
                {t('cookies.accept')}
              </button>
            </div>

          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};

export default CookieBanner;
