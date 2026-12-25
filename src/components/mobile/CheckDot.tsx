import React from 'react';
import { Check } from 'lucide-react';

/**
 * La coche ronde des listes mobiles : un anneau de la couleur donnée, plein
 * une fois fait. Purement visuelle, à poser DANS le bouton de 44 px qui porte
 * le rôle et le libellé.
 */
const CheckDot: React.FC<{ checked: boolean; color?: string }> = ({ checked, color = 'rgb(var(--color-accent-solid))' }) => (
  <span
    aria-hidden="true"
    className="flex size-6 shrink-0 items-center justify-center rounded-full transition-colors duration-200"
    style={checked
      ? { backgroundColor: color }
      : { boxShadow: `inset 0 0 0 2px ${color}`, backgroundColor: `color-mix(in srgb, ${color} 16%, transparent)` }}
  >
    {checked && <Check size={16} strokeWidth={3} className="text-white" />}
  </span>
);

export default CheckDot;
