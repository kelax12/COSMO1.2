import React from 'react';
import { ChevronRight } from 'lucide-react';
import type { PageTone } from '@/components/layout/page-tone';

interface HomeBlockProps {
  /** Le module : le bloc prend sa couleur, et ce qu'il porte s'y accorde (`.m-block`, index.css). */
  tone: PageTone;
  title: string;
  /** Un compte à droite du titre, à la place du chevron. */
  count?: string;
  onOpen: () => void;
  children: React.ReactNode;
  'data-testid'?: string;
}

/** Une section de l'accueil (maquette 400) : un bloc plein, dont le titre ouvre la page du module. */
export const HomeBlock: React.FC<HomeBlockProps> = ({ tone, title, count, onOpen, children, ...rest }) => (
  <section data-tone={tone} className="m-on-tone m-block" {...rest}>
    <h2>
      <button type="button" onClick={onOpen} className="flex min-h-touch w-full items-center gap-3 text-left font-hero text-display font-bold tracking-[-0.035em]">
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {count
          ? <span className="shrink-0 text-title tabular-nums">{count}</span>
          : <ChevronRight size={24} strokeWidth={2.4} aria-hidden="true" className="shrink-0" />}
      </button>
    </h2>
    {children}
  </section>
);

/** Filet entre deux lignes, dans l'encre du bloc. */
export const ROW_LINE = 'border-t border-[rgb(var(--color-text-primary)/0.18)]';

/** Dernière ligne d'une carte : elle mène à la page entière. */
export const MoreRow: React.FC<{ label: string; icon: React.ReactNode; onClick: () => void }> = ({ label, icon, onClick }) => (
  <button type="button" onClick={onClick} className="flex w-full items-center text-left">
    <span aria-hidden="true" className="mr-3.5 flex w-6 shrink-0 justify-center text-[rgb(var(--color-accent))]">{icon}</span>
    <span className={`flex min-h-[50px] flex-1 items-center ${ROW_LINE}`}>
      <span className="flex-1 text-body text-[rgb(var(--color-text-primary))]">{label}</span>
      <ChevronRight size={20} aria-hidden="true" className="shrink-0 text-[rgb(var(--color-text-muted))]" />
    </span>
  </button>
);

export const EmptyLine: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="py-4 text-label text-[rgb(var(--color-text-muted))]">{children}</p>
);

/** Lignes en attente de données : la carte garde sa place. */
export const RowsSkeleton: React.FC<{ rows?: number }> = ({ rows = 3 }) => (
  <div aria-hidden="true" className="animate-pulse py-2">
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="flex h-12 items-center gap-3.5">
        <span className="size-6 rounded-full bg-[rgb(var(--color-chip-bg))]" />
        <span className="h-3.5 flex-1 rounded-full bg-[rgb(var(--color-chip-bg))]" />
      </div>
    ))}
  </div>
);
