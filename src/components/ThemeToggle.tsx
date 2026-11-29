import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { Sun, Moon } from 'lucide-react';
import { useDarkMode } from '@/hooks/useDarkMode';
import { VISIBLE_THEMES, type Theme } from '@/lib/theme';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';

interface ThemeToggleProps {
  className?: string;
  /** true → segmented control (un bouton par thème) ; false (défaut) → bouton cyclique */
  showLabel?: boolean;
  /** Bouton cyclique dressé à la verticale : la sidebar repliée (80 px) n'a pas la largeur. */
  vertical?: boolean;
}

const THEMES: { id: Theme; labelKey: KeyOf<'common'> }[] = [
  // Libellés = CLÉS : constante de module, donc évaluée au premier import.
  { id: 'light', labelKey: 'theme.light' },
  { id: 'dark',  labelKey: 'theme.dark'  },
  { id: 'gris',  labelKey: 'theme.grey'  },
  { id: 'noir',  labelKey: 'theme.black' },
];

/* Géométrie du curseur de verre : piste 78 × 32 (bordure comprise), curseur
   36 × 24 posé à 3 px du bord. Les icônes sont centrées sur ses deux arrêts.
   La piste est sur `--color-hover`, pas `--color-surface` : en Clair la surface
   est blanc pur et le verre blanc y disparaissait. */
const GLASS_TRAVEL = { horizontal: 34, vertical: 28 } as const;

const ThemeToggle: React.FC<ThemeToggleProps> = ({ className = '', showLabel = false, vertical = false }) => {
  const { t } = useT('common');
  const { theme, setTheme, toggleTheme } = useDarkMode();
  /** Compteur de reflets : chaque clic remonte le reflet, qui balaie le verre une fois. */
  const [glint, setGlint] = useState(0);
  // Sombre et Noir masqués (décision d'Axel) : toujours appliqués s'ils sont enregistrés.
  const visibleThemes = THEMES.filter((th) => VISIBLE_THEMES.includes(th.id));

  /* ── Segmented control ──
     Un seul indicateur (layoutId) glisse sous l'option active au lieu que
     chaque bouton porte son propre fond — lecture plus proche d'un
     segmented control natif que de boutons qui s'allument indépendamment. */
  if (showLabel) {
    return (
      <div
        // `flex-wrap` : 4 thèmes × 60px ne tiennent pas sur un écran de 375px
        // dans le panneau Réglages — sans ça le 4ᵉ bouton déborde.
        className={`inline-flex flex-wrap items-center gap-0.5 p-1 bg-[rgb(var(--color-background))] border border-[rgb(var(--color-border))] rounded-xl ${className}`}
        role="radiogroup"
        aria-label={t('theme.label')}
      >
        {visibleThemes.map(({ id, labelKey }) => {
          const active = theme === id;
          return (
            <button
              key={id}
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(id)}
              style={{ minHeight: '36px', minWidth: '60px' }}
              className="relative flex items-center justify-center px-3 py-1.5 rounded-lg"
            >
              {active && (
                <motion.span
                  layoutId="theme-toggle-active"
                  className="absolute inset-0 rounded-lg bg-[rgb(var(--color-surface))] border border-[rgb(var(--color-border))] shadow-sm"
                  transition={{ type: 'spring', stiffness: 500, damping: 34 }}
                />
              )}
              <span
                className={`relative text-xs font-semibold transition-colors duration-150 ${
                  active ? 'text-[rgb(var(--color-text-primary))]' : 'text-[rgb(var(--color-text-muted))] hover:text-[rgb(var(--color-text-secondary))]'
                }`}
              >
                {t(labelKey)}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  /* ── Bouton cyclique : curseur de verre (maquette 13) ──
     Soleil = Clair, lune = Gris. Sombre et Noir, masqués mais toujours appliqués
     s'ils sont enregistrés, se rangent côté lune. Le changement de thème
     lui-même est la marée de `@/lib/theme-transition` ; ce bouton a sa propre
     capture (`viewTransitionName`, règles dans `index.css`) pour que le verre
     glisse pendant que la vague monte. */
  const current = THEMES.find((th) => th.id === theme) ?? THEMES[0];
  const onMoonSide = theme !== 'light';
  const travel = onMoonSide ? (vertical ? GLASS_TRAVEL.vertical : GLASS_TRAVEL.horizontal) : 0;
  const muted = 'text-[rgb(var(--color-text-muted))]';

  return (
    <button
      type="button"
      role="switch"
      aria-checked={onMoonSide}
      onClick={() => {
        setGlint((n) => n + 1);
        toggleTheme();
      }}
      title={t('theme.title', { name: t(current.labelKey) })}
      aria-label={t('theme.aria', { name: t(current.labelKey) })}
      style={{ viewTransitionName: 'theme-toggle' }}
      className={`relative flex items-center justify-between overflow-hidden rounded-full border border-[rgb(var(--color-border))] bg-[rgb(var(--color-hover))] transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--color-accent))]/40 ${
        vertical ? 'h-[72px] w-8 flex-col py-3.5' : 'h-8 w-[78px] px-3.5'
      } ${className}`}
    >
      <motion.span
        aria-hidden="true"
        className={`absolute left-[3px] top-[3px] overflow-hidden rounded-full border transition-colors duration-300 ${
          vertical ? 'h-9 w-6' : 'h-6 w-9'
        } ${onMoonSide ? 'border-white/20 bg-white/10' : 'border-slate-900/10 bg-white/90'}`}
        initial={false}
        animate={vertical ? { y: travel } : { x: travel }}
        transition={{ type: 'spring', stiffness: 420, damping: 22 }}
      >
        {glint > 0 && (
          <motion.span
            key={glint}
            className="absolute -bottom-1 -top-1 w-[5px] -skew-x-[20deg] bg-white/80"
            initial={{ left: -10, opacity: 1 }}
            animate={{ left: 44, opacity: 0.4 }}
            transition={{ duration: 0.7, ease: 'easeOut' }}
          />
        )}
      </motion.span>
      <Sun
        size={14}
        aria-hidden="true"
        className={`relative transition-colors duration-300 ${onMoonSide ? muted : 'text-amber-500'}`}
      />
      <Moon
        size={14}
        aria-hidden="true"
        className={`relative transition-colors duration-300 ${onMoonSide ? 'text-[rgb(var(--color-accent))]' : muted}`}
      />
    </button>
  );
};

export default ThemeToggle;
