// Menu « Fonctionnalités » du parcours perso : les cinq modules, avec les
// tuiles du hero. `ModulesMenu` vit dans la rangée du header (dès `lg`),
// `ModulesGrid` dans le menu burger.
//
// Chaque module mène à son panneau de la section « Fonctionnalités »
// (`#module-okr`…) : la position dans le deck épinglé se calcule dans
// `FeaturesSection`, qui écoute ces liens.
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { useT } from '@/i18n/useT';
import type { KeyOf } from '@/i18n/catalog';
import { TUILES } from './hero-tuiles';
import { moduleHref, type ModuleId } from './module-anchor';

const TEXTES: Record<ModuleId, { nom: KeyOf<'landing'>; detail: KeyOf<'landing'> }> = {
  tasks: { nom: 'hero.modules.tasks', detail: 'nav.modules.tasksDetail' },
  habits: { nom: 'hero.modules.habits', detail: 'nav.modules.habitsDetail' },
  agenda: { nom: 'hero.modules.agenda', detail: 'nav.modules.agendaDetail' },
  okr: { nom: 'hero.modules.okr', detail: 'nav.modules.okrDetail' },
  stats: { nom: 'nav.modules.stats', detail: 'nav.modules.statsDetail' },
};

const ORDRE: ModuleId[] = ['tasks', 'habits', 'agenda', 'okr', 'stats'];

const MODULES = ORDRE.flatMap((id) => {
  const tuile = TUILES.find(({ cle }) => cle === id);
  return tuile ? [{ id, Icone: tuile.Icone, fond: tuile.degrade, ...TEXTES[id] }] : [];
});

interface ModulesMenuProps {
  href: string;
  label: string;
  current: boolean;
  linkClassName: string;
  onDemo: () => void;
}

/**
 * Ouvert au survol, au focus clavier, fermé par Échap (WCAG 1.4.13) et au
 * choix d'un module. Le lien parent reste cliquable et mène à la section.
 */
export const ModulesMenu: React.FC<ModulesMenuProps> = ({ href, label, current, linkClassName, onDemo }) => {
  const { t } = useT('landing');
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLLIElement>(null);
  const linkRef = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Le focus ne reste pas dans un panneau devenu invisible. Remis AVANT la
      // fermeture : ce focus rouvrirait le menu.
      if (rootRef.current?.contains(document.activeElement)) linkRef.current?.focus();
      setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const itemCls =
    'flex items-center gap-3 rounded-xl p-2.5 transition-colors hover:bg-slate-900/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

  return (
    <li
      ref={rootRef}
      className="relative"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <a
        ref={linkRef}
        href={href}
        aria-current={current ? 'location' : undefined}
        aria-expanded={open}
        onClick={() => setOpen(false)}
        className={linkClassName}
      >
        {label}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`}
        />
      </a>
      {/* `pt-4` et non une marge : le pointeur traverse l'écart sans quitter le `<li>`. */}
      <div
        className={`absolute left-1/2 top-full z-50 -translate-x-1/2 pt-4 transition-opacity duration-150 motion-reduce:transition-none ${
          open ? 'visible opacity-100' : 'invisible opacity-0'
        }`}
      >
        <ul className="grid w-[36rem] grid-cols-2 gap-1 rounded-2xl border border-slate-900/10 bg-white p-3 shadow-[0_24px_60px_-24px_rgba(15,23,42,0.35)]">
          {MODULES.map(({ id, Icone, fond, nom, detail }) => (
            <li key={id}>
              <a href={moduleHref(id)} onClick={() => setOpen(false)} className={itemCls}>
                <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${fond}`} aria-hidden="true">
                  <Icone className="size-5 text-white" strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-900">{t(nom)}</span>
                  <span className="block text-[13px] text-slate-600">{t(detail)}</span>
                </span>
              </a>
            </li>
          ))}
          <li className="flex">
            <button
              type="button"
              onClick={onDemo}
              className={`${itemCls} w-full text-left text-sm font-semibold text-blue-700`}
            >
              {t('hero.demoCta')}
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </li>
        </ul>
      </div>
    </li>
  );
};

/** Les mêmes modules dans le menu burger, sous « Fonctionnalités ». */
export const ModulesGrid: React.FC<{ onNavigate: () => void }> = ({ onNavigate }) => {
  const { t } = useT('landing');
  return (
    <ul className="mb-1 grid grid-cols-2 gap-1">
      {MODULES.map(({ id, Icone, fond, nom }) => (
        <li key={id}>
          <a
            href={moduleHref(id)}
            onClick={onNavigate}
            className="flex min-h-touch items-center gap-2.5 rounded-lg px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-900/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${fond}`} aria-hidden="true">
              <Icone className="size-4 text-white" strokeWidth={1.75} />
            </span>
            {t(nom)}
          </a>
        </li>
      ))}
    </ul>
  );
};
