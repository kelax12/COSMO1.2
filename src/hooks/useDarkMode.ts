import { useState, useEffect } from 'react';
import {
  applyTheme,
  resolveInitialTheme,
  THEME_STORAGE_KEY,
  type Theme,
} from '@/lib/theme';
import { runThemeTransition } from '@/lib/theme-transition';

export type { Theme };

/** Ordre de cyclage du bouton unique : clair ↔ gris (Sombre et Noir sont masqués). */
const CYCLE: Theme[] = ['light', 'gris'];

export const useDarkMode = () => {
  const [theme, setThemeState] = useState<Theme>(resolveInitialTheme);

  const [isDark, setIsDark] = useState(theme !== 'light');

  useEffect(() => {
    setIsDark(theme !== 'light');
    applyTheme(window.document.documentElement, theme);
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  /* Le thème est posé sur <html> DANS le rappel de la transition : la capture
     du nouveau rendu a lieu à sa sortie, l'effet ci-dessus viendrait trop tard. */
  const commit = (next: Theme) => {
    if (next === theme) return;
    runThemeTransition(() => {
      applyTheme(window.document.documentElement, next);
      setThemeState(next);
    });
  };

  const setTheme = (t: Theme) => commit(t);

  const toggleTheme = () => commit(CYCLE[(CYCLE.indexOf(theme) + 1) % CYCLE.length]);

  return {
    theme,
    isDark,
    setTheme,
    toggleTheme,
  };
};
