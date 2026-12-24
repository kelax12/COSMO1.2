import React from 'react';
import { formatNumber } from '@/i18n/format';

interface Props {
  title: string;
  heading: 'h2' | 'h3';
  /** Sous le titre : rythme, ou part de la personne. */
  status: React.ReactNode;
  /** Progression, 0 à 100. */
  progress: number;
  onToggle: () => void;
  /** `undefined` : le clic mène ailleurs, il ne déplie rien. */
  open?: boolean;
  actions?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Un objectif en grand : titre, état, pourcentage. Fermé, tout le panneau se
 * clique ; ouvert, seulement son en-tête, pour laisser vivre les champs dessous.
 */
const OKRPanelFrame: React.FC<Props> = ({ title, heading: Heading, status, progress, onToggle, open, actions, children }) => (
  <div
    className={`rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-8 py-7 transition-colors ${
      open ? '' : 'relative hover:border-[rgb(var(--color-accent)/0.5)]'
    }`}
  >
    <div className={`flex items-start gap-6 ${open ? 'relative' : ''}`}>
      <div className="min-w-0 flex-1">
        <Heading className="text-2xl font-medium leading-tight text-[rgb(var(--color-text-primary))]">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="break-words text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[rgb(var(--color-accent))]"
          >
            {title}
          </button>
        </Heading>
        <div className="mt-1.5 text-sm">{status}</div>
      </div>
      {actions && <div className="relative z-10 flex shrink-0 pt-1.5">{actions}</div>}
      <span className="shrink-0 text-5xl font-medium leading-none tabular-nums text-[rgb(var(--color-text-primary))]">
        {formatNumber(progress / 100, { style: 'percent', maximumFractionDigits: 0 })}
      </span>
    </div>
    {children}
  </div>
);

export default OKRPanelFrame;
