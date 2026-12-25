import React from 'react';

/**
 * Icônes de la barre d'onglets : contour au repos, forme PLEINE quand l'onglet
 * est actif. Le détail intérieur (coche, reliure) se redessine alors dans la
 * couleur de la barre, sinon il disparaîtrait dans l'aplat.
 */
interface Glyph { shape: string; detail?: string }

const GLYPHS = {
  home: { shape: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z' },
  tasks: { shape: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z', detail: 'm8 12 3 3 5-6' },
  agenda: { shape: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', detail: 'M3 10h18M8 2v5M16 2v5' },
  habits: { shape: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', detail: 'm8.5 12 2.5 2.5 4.5-5' },
  enterprise: { shape: 'M6 3h12a1 1 0 0 1 1 1v17H5V4a1 1 0 0 1 1-1z', detail: 'M9 7.5h.01M15 7.5h.01M9 12h.01M15 12h.01M10 21v-4h4v4' },
  create: { shape: 'M12 4v16M4 12h16' },
} satisfies Record<string, Glyph>;

export type TabGlyph = keyof typeof GLYPHS;

export const TabIcon: React.FC<{ name: TabGlyph; active?: boolean }> = ({ name, active = false }) => {
  const { shape, detail }: Glyph = GLYPHS[name];
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={shape} fill={active ? 'currentColor' : 'none'} />
      {detail && <path d={detail} stroke={active ? 'rgb(var(--color-background))' : 'currentColor'} />}
    </svg>
  );
};
