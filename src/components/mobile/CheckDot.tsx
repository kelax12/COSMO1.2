import React from 'react';
import { Check } from 'lucide-react';

/**
 * La coche ronde des listes mobiles : un anneau, plein une fois fait, gris ou à la couleur de l'ÉCRAN (`--check-ring`)
 * (décision d'Axel : la catégorie se lit en toutes lettres, jamais par la
 * couleur de la coche). Purement visuelle, à poser DANS le bouton de 44 px qui
 * porte le rôle et le libellé.
 */
const CheckDot: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    aria-hidden="true"
    className={`flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
      checked
        ? 'bg-[rgb(var(--color-accent-solid))]'
        : 'shadow-[inset_0_0_0_2px_var(--check-ring,rgb(var(--color-text-muted)/0.75))]'
    }`}
  >
    {checked && <Check size={16} strokeWidth={3} className="text-[rgb(var(--color-accent-solid-foreground))]" />}
  </span>
);

export default CheckDot;
