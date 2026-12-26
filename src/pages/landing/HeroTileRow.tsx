// Les cinq tuiles en rangée, au-dessus du titre, quand l'écran est trop étroit
// pour les disperser autour (elles passaient sous le texte). Même mouvement
// que la rangée de la CTA finale, en plus grand. Entrée en CSS, comme
// `HeroIconScatter` : visible sans GSAP, posée sous mouvement réduit.
import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ecouleDansLaCopie } from './hero-copie';

export interface TuileRangee {
  cle: string;
  Icone: LucideIcon;
  /** Fond et anneau de la tuile. */
  fond: string;
}

interface Props {
  tuiles: TuileRangee[];
  /** Point de bascule et marges, posés par le hero. */
  className: string;
}

const HeroTileRow: React.FC<Props> = ({ tuiles, className }) => {
  const [ecoule] = useState(ecouleDansLaCopie);
  return (
    <div className={`flex justify-center gap-[2vw] sm:gap-4 ${className}`} aria-hidden="true">
      {tuiles.map(({ cle, Icone, fond }, i) => {
        const d = 60 + i * 90 - ecoule;
        return (
          <div
            key={cle}
            className="hero-scatter"
            style={{ ['--d' as string]: `${d}ms`, ['--tx' as string]: '0px', ['--ty' as string]: '28px' }}
          >
            <div
              className="hero-tile-idle"
              style={{
                ['--r' as string]: `${(i - 2) * 4}deg`,
                ['--di' as string]: `${d + 1000}ms`,
                ['--dur' as string]: `${7 + i * 0.9}s`,
              }}
            >
              <div className={`flex size-[clamp(3rem,16vw,5.25rem)] items-center justify-center rounded-[1.4rem] ring-1 ${fond}`}>
                <Icone className="size-1/2 text-white" strokeWidth={1.75} />
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default HeroTileRow;
