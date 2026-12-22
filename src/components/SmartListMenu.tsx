import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { TAP_AREA_44_Y } from '@/components/mobile/tap-area';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, Sparkles, Sun } from 'lucide-react';
import { SMART_PRESETS, type SmartRulePreset, type TaskList } from '@/modules/lists';
import { useT } from '@/i18n/useT';

interface SmartListMenuProps {
  /** Liste complète des listes smart existantes (pour pouvoir les supprimer par id) */
  existingSmartLists: TaskList[];
  /** Callback : active un preset (le crée s'il n'existe pas, le sélectionne sinon) */
  onSelect: (preset: SmartRulePreset) => void;
  /** Callback : révoque (supprime définitivement) une liste smart */
  onRevokeSmart: (list: TaskList) => void;
  /** Liste actuellement épinglée par défaut, si elle existe */
  defaultList?: TaskList | null;
  /** Callback : révoque le statut "liste par défaut" (unpin, ne supprime pas la liste) */
  onRevokeDefault?: (list: TaskList) => void;
  /** État courant de la chip "Aujourd'hui" : true = masquée, false = visible */
  todayHidden?: boolean;
  /** Callback : toggle de la visibilité de la chip "Aujourd'hui" */
  onToggleToday?: () => void;
  /** Compteur de tâches du jour (pour affichage dans la popup) */
  todayCount?: number;
}

const COLOR_HEX: Record<string, string> = {
  red:    '#EF4444',
  blue:   '#3B82F6',
  purple: '#8B5CF6',
  orange: '#F97316',
  yellow: '#F59E0B',
};

/**
 * Menu déroulant des filtres dynamiques. Rendu via React Portal vers
 * document.body pour échapper aux overflow:hidden des parents (la barre
 * de chips a overflow-x-auto qui clippait le popover avant ce refactor).
 *
 * Disposition reprise de la version test : en-tête + ligne « Aujourd'hui »
 * (toggle show/hide) + presets smart (✓ quand actif). La révocation d'une
 * smart list et l'épinglage par défaut restent accessibles via les actions
 * au survol de chaque chip (TaskListsBar).
 */
const SmartListMenu: React.FC<SmartListMenuProps> = ({
  existingSmartLists,
  onSelect,
  onRevokeSmart,
  todayHidden = false,
  onToggleToday,
  todayCount = 0,
}) => {
  const { t } = useT('tasks');
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const [popoverPos, setPopoverPos] = useState<{ top: number; right: number } | null>(null);

  // Mesure la position viewport du trigger → place le popover en position:fixed.
  // Re-mesure au resize / scroll pour suivre les changements de layout.
  useLayoutEffect(() => {
    if (!open) { setPopoverPos(null); return; }
    const measure = () => {
      const el = triggerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setPopoverPos({
        top: r.bottom + 8,
        right: window.innerWidth - r.right,
      });
    };
    measure();
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [open]);

  // Ferme au clic en dehors (du trigger ET du popover)
  useEffect(() => {
    if (!open) return;
    const onClickOutside = (e: MouseEvent) => {
      const t = e.target as Node;
      const insideTrigger = triggerRef.current?.contains(t);
      const insidePopover = popoverRef.current?.contains(t);
      if (!insideTrigger && !insidePopover) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Index des smart lists existantes par preset key pour lookup rapide
  const smartByPreset = new Map<SmartRulePreset, TaskList>();
  for (const list of existingSmartLists) {
    if (list.smartRule) smartByPreset.set(list.smartRule, list);
  }

  // Contenu interne du popover — disposition épurée (version test)
  const popoverInner = (
    <>
      {/* En-tête */}
      <div className="px-4 py-3 border-b border-[rgb(var(--color-border))] bg-violet-50 dark:bg-violet-900/20">
        <span className="font-bold text-sm text-[rgb(var(--color-text-primary))]">{t('smartLists.title')}</span>
        <p className="text-[11px] text-[rgb(var(--color-text-muted))] mt-1">
          {t('smartLists.hint')}
        </p>
      </div>

      <ul className="py-1 max-h-80 overflow-y-auto">
        {/* "Aujourd'hui" — toggle show/hide */}
        {onToggleToday && (
          <li>
            <button
              type="button"
              role="menuitem"
              onClick={() => { onToggleToday(); setOpen(false); }}
              className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[rgb(var(--color-hover))] transition-colors border-b border-[rgb(var(--color-border))] focus-visible:outline-none"
            >
              <Sun size={15} className="shrink-0 text-emerald-500" aria-hidden />
              <span className="flex-1 font-medium text-sm text-[rgb(var(--color-text-primary))]">
                {todayHidden ? t('lists.showTodaySmartList') : t('lists.hideTodaySmartList')}
              </span>
              {!todayHidden && <span className="text-xs text-[rgb(var(--color-text-muted))]">({todayCount})</span>}
            </button>
          </li>
        )}

        {/* Smart presets */}
        {SMART_PRESETS.map(preset => {
          const existing = smartByPreset.get(preset.preset);
          const isActive = !!existing;
          return (
            <li key={preset.preset}>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  // Active → un clic supprime la liste intelligente (elle disparaît
                  // de la barre de chips). Inactive → la crée et la sélectionne.
                  if (existing) onRevokeSmart(existing);
                  else onSelect(preset.preset);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[rgb(var(--color-hover))] transition-colors focus-visible:outline-none"
              >
                <span
                  className="w-3 h-3 rounded-full shrink-0"
                  style={{ backgroundColor: COLOR_HEX[preset.color] || '#64748B' }}
                  aria-hidden
                />
                <span className="flex-1 font-medium text-sm text-[rgb(var(--color-text-primary))]">
                  {t(preset.labelKey)}
                </span>
                {isActive && <Check size={15} className="shrink-0 text-emerald-500" aria-hidden />}
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );

  // Popover en portal — échappe aux overflow:hidden parents (chips bar, sidebar…)
  const popoverContent = (
    <AnimatePresence>
      {open && popoverPos && (
        <motion.div
          ref={popoverRef}
          initial={{ opacity: 0, scale: 0.95, y: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -8 }}
          transition={{ duration: 0.12 }}
          style={{
            position: 'fixed',
            top: popoverPos.top,
            right: popoverPos.right,
            zIndex: 9999,
          }}
          className="w-72 max-w-[calc(100vw-32px)] bg-[rgb(var(--color-surface))] rounded-xl shadow-2xl border border-[rgb(var(--color-border))] overflow-hidden"
          role="menu"
        >
          {popoverInner}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(v => !v)}
        // Chip Spotify — MOBILE UNIQUEMENT : même taille/forme que les autres
        // chips de la barre (pilule pleine h-9, sans bordure en tirets).
        // Desktop (sm+) : forme d'origine inchangée (bordure pointillée, rounded-lg).
        // Maquette 143 : sur mobile le violet part, la pastille
        // prend le gris de ses voisines (un seul accent dans l'app).
        className={`inline-flex shrink-0 items-center gap-1.5 px-3 sm:px-3 h-9 sm:h-auto sm:min-h-0 sm:py-2 ${TAP_AREA_44_Y} rounded-full sm:rounded-lg border-2 border-[rgb(var(--color-chip-outline))] sm:border-dashed sm:border-violet-300 dark:sm:border-violet-600 bg-[rgb(var(--color-chip-bg))] sm:bg-transparent text-label sm:text-sm font-medium text-[rgb(var(--color-text-secondary))] sm:text-violet-700 dark:sm:text-violet-400 hover:bg-[rgb(var(--color-hover))] sm:hover:bg-violet-100 dark:sm:hover:bg-violet-900/30 sm:hover:border-violet-500 sm:hover:text-violet-600 dark:sm:hover:text-violet-300 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500`}
        title={t('smartLists.create')}
        aria-label={`${t('lot7Tasks.smart')}, ${t('smartLists.create')}`}
        aria-expanded={open}
      >
        <Sparkles size={13} className="sm:hidden" />
        <Sparkles size={16} className="hidden sm:inline" />
        <span>{t('lot7Tasks.smart')}</span>
      </button>
      {typeof document !== 'undefined' && createPortal(popoverContent, document.body)}
    </>
  );
};

export default SmartListMenu;
