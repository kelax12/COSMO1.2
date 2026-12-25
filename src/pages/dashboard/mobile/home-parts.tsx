import React from 'react';
import { ChevronRight } from 'lucide-react';

/** La carte d'une section de l'accueil : une surface, jamais de carte dedans. */
export const HomeCard: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="overflow-hidden rounded-card bg-[rgb(var(--color-surface))] pl-4">{children}</div>
);

/** Filet entre deux lignes : aligné sur le texte, il file jusqu'au bord droit. */
export const ROW_LINE = 'border-t border-[rgb(var(--color-border-muted))]';

/** Dernière ligne d'une carte : elle mène à la page entière. */
export const MoreRow: React.FC<{ label: string; icon: React.ReactNode; onClick: () => void }> = ({ label, icon, onClick }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center text-left">
    <span aria-hidden="true" className="mr-3.5 flex w-6 shrink-0 justify-center text-[rgb(var(--color-accent))]">{icon}</span>
    <span className={`flex min-h-[50px] flex-1 items-center pr-4 ${ROW_LINE}`}>
      <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">{label}</span>
      <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
    </span>
  </button>
);

export const EmptyLine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-4 pr-4 text-label text-[rgb(var(--color-text-muted))]">{children}</p>
);

/** Lignes en attente de données : la carte garde sa place. */
export const RowsSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div aria-hidden="true" className="animate-pulse py-2 pr-4">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex h-12 items-center gap-3.5">
        <span className="size-6 rounded-full bg-[rgb(var(--color-chip-bg))]" />
        <span className="h-3.5 flex-1 rounded-full bg-[rgb(var(--color-chip-bg))]" />
      </div>
    ))}
  </div>
);
