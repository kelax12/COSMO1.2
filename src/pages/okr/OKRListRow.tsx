import React from 'react';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import { formatDate, formatNumber } from '@/i18n/format';

interface Props {
  title: string;
  /** Sous le titre : rythme, ou part de la personne. */
  status: React.ReactNode;
  /** Progression, 0 à 100. */
  progress: number;
  category?: { name: string; color?: string | null };
  endDate?: string;
  /** Liste pleine largeur : ligne plus haute, catégorie et échéance en colonnes. */
  wide: boolean;
  onClick: () => void;
  /** `undefined` : le clic mène ailleurs, il n'ouvre pas de détail ici. */
  selected?: boolean;
  /** À droite du taux, liste large. Fourni, même vide, il réserve sa colonne. */
  action?: React.ReactNode;
}

const COLUMN = 'min-w-0 text-sm text-[rgb(var(--color-text-secondary))]';

/** Les lignes, séparées d'un filet léger ; la liste étroite respire un peu plus. */
export const OKRList = ({ wide, children }: { wide: boolean; children: React.ReactNode }) => (
  <ul className={`divide-y divide-[rgb(var(--color-border))] [&>li:first-child]:pt-0 [&>li:last-child]:pb-0 ${wide ? '[&>li]:py-1' : '[&>li]:py-2'}`}>
    {children}
  </ul>
);

/** Un groupe de la page (perso, entreprise, terminés) : sa propre carte. */
export const OKRGroup = ({ children, ...props }: React.ComponentProps<'section'>) => (
  <section {...props} className="rounded-2xl border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] p-3">
    {children}
  </section>
);

/** Titre d'un groupe. */
export const OKR_GROUP_TITLE = 'px-3 pb-2 pt-1 text-label text-[rgb(var(--color-text-muted))]';

/** Une ligne de la liste des objectifs, personnels ou d'entreprise. */
const OKRListRow: React.FC<Props> = ({ title, status, progress, category, endDate, wide, onClick, selected, action }) => {
  const row = (
  <button
    type="button"
    onClick={onClick}
    aria-expanded={selected}
    className={`grid w-full gap-x-4 rounded-lg px-3 text-left transition-colors ${
      wide
        ? 'grid-cols-[minmax(0,1fr)_120px_130px_56px] items-center py-4 xl:grid-cols-[minmax(0,1fr)_200px_170px_64px]'
        : 'grid-cols-[minmax(0,1fr)_auto] py-2.5'
    } ${selected ? 'bg-[rgb(var(--color-accent)/0.1)]' : 'hover:bg-[rgb(var(--color-hover))]'}`}
  >
    <span className="min-w-0">
      <span className="block break-words text-body text-[rgb(var(--color-text-primary))]">{title}</span>
      {wide && <span className="mt-0.5 block text-label">{status}</span>}
    </span>
    {wide && (
      <>
        <span className={`${COLUMN} flex items-center gap-2`}>
          {category && (
            <>
              <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: category.color || NO_CATEGORY_COLOR }} aria-hidden="true" />
              <span className="truncate">{category.name}</span>
            </>
          )}
        </span>
        <span className={COLUMN}>
          {endDate && formatDate(new Date(endDate), { day: 'numeric', month: 'long', year: 'numeric' })}
        </span>
      </>
    )}
    <span className="text-right text-body tabular-nums text-[rgb(var(--color-text-primary))]">
      {formatNumber(progress / 100, { style: 'percent', maximumFractionDigits: 0 })}
    </span>
    {!wide && <span className="col-span-2 mt-0.5 text-label">{status}</span>}
  </button>
  );
  if (!wide || action === undefined) return row;
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{row}</div>
      <div className="flex w-32 shrink-0 justify-end pr-2">{action}</div>
    </div>
  );
};

export default OKRListRow;
