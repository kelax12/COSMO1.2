import React from 'react';
import { NO_CATEGORY_COLOR } from '@/lib/category-colors';
import { formatDate, formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';

interface Props {
  title: string;
  /** Sous le titre : rythme, ou part de la personne. */
  status: React.ReactNode;
  /** Progression, 0 à 100. */
  progress: number;
  /** Résultats clés finis et total, montrés dans la liste large. */
  krs: { done: number; total: number };
  category?: { name: string; color?: string | null };
  endDate?: string;
  /** Liste pleine largeur : ligne plus haute, catégorie et échéance en colonnes. */
  wide: boolean;
  onClick: () => void;
  /** `undefined` : le clic mène ailleurs, il n'ouvre pas de détail ici. */
  selected?: boolean;
  /** À droite du taux, liste large. Même vide, il garde sa colonne. */
  action: React.ReactNode;
  /** Une ligne de la page porte « Archiver » : la colonne s'élargit partout. */
  reserveArchive: boolean;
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

/** Un trait par résultat clé, les finis d'abord, sous le compte « 2 sur 3 ». */
const KrMarks = ({ done, total }: Props['krs']) => {
  const { t } = useT('okr');
  return (
    <span className="min-w-0">
      <span className="block text-label tabular-nums text-[rgb(var(--color-text-secondary))]">
        <span className="sr-only">{t('card.keyResults')} : </span>
        {t('card.valueOf', { value: done, target: total })}
      </span>
      <span className="mt-1.5 flex flex-wrap gap-1" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span key={i} className={`h-[5px] w-[13px] rounded-full ${i < done ? 'bg-[rgb(var(--color-accent-solid))]' : 'bg-[rgb(var(--color-border-strong))]'}`} />
        ))}
      </span>
    </span>
  );
};

/** Une ligne de la liste des objectifs, personnels ou d'entreprise. */
const OKRListRow: React.FC<Props> = ({ title, status, progress, krs, category, endDate, wide, onClick, selected, action, reserveArchive }) => {
  const row = (
  <button
    type="button"
    onClick={onClick}
    aria-expanded={selected}
    className={`grid w-full gap-x-4 rounded-lg px-3 text-left transition-colors ${
      wide
        ? 'grid-cols-[minmax(0,1fr)_100px_120px_130px_56px] items-center py-4 xl:grid-cols-[minmax(0,1fr)_150px_200px_170px_64px]'
        : 'grid-cols-[minmax(0,1fr)_auto] py-2.5'
    } ${selected ? 'bg-[rgb(var(--color-accent)/0.1)]' : 'hover:bg-[rgb(var(--color-hover))]'}`}
  >
    <span className="min-w-0">
      <span className="block break-words text-body text-[rgb(var(--color-text-primary))]">{title}</span>
      {wide && <span className="mt-0.5 block text-label">{status}</span>}
    </span>
    {wide && (
      <>
        <KrMarks {...krs} />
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
  // Même enveloppe dans les deux largeurs : sinon ouvrir le détail recrée le bouton et perd le focus.
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">{row}</div>
      {wide && <div className={`flex shrink-0 items-center justify-end gap-1 pr-2 ${reserveArchive ? 'w-[10.5rem]' : 'w-11'}`}>{action}</div>}
    </div>
  );
};

export default OKRListRow;
