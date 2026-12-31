import React, { useEffect, useRef, useState } from 'react';
import { Check, Plus, Settings2, X } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { TouchTarget, haptic } from '@/components/mobile';
import { buildTree, CATEGORY_MAX_DEPTH, useCreateCategory, type Category, type CategoryNode } from '@/modules/categories';
import { CATEGORY_COLORS, getColorHex, textOnCategoryColor } from '@/lib/category-colors';
import { useT } from '@/i18n/useT';

type SheetCategory = Pick<Category, 'id' | 'name' | 'color'> & { parentId?: string | null; position?: number };

interface Props {
  open: boolean;
  onClose: () => void;
  categories: SheetCategory[];
  /** Chaîne vide : aucune. */
  selectedId: string;
  /** Rappelé avec la catégorie touchée, ou la chaîne vide. La feuille se ferme d'elle-même. */
  onPick: (id: string) => void;
  /** Fourni par un FILTRE (« Toutes les catégories ») : rien ne s'y crée. Absent : « Sans catégorie ». */
  emptyLabel?: string;
  /** Renommer, déplacer, supprimer : la fenêtre « Modifier les catégories », montée par l'appelant. */
  onManage?: () => void;
}

const treeOf = (categories: SheetCategory[]) =>
  buildTree(categories.map((c, index) => ({ ...c, parentId: c.parentId ?? null, position: c.position ?? index })) as Category[]);
const hexOf = (color: string) => (color.startsWith('#') ? color : getColorHex(color));
const paint = (color: string): React.CSSProperties => ({ backgroundColor: hexOf(color), color: textOnCategoryColor(hexOf(color)) });

interface Place { id: string; label: string; color: string; depth: number }

/** Un nœud et toute sa descendance, à plat : « Travail », « SEO », « SEO › Backlinks ». */
const places = ({ category, children }: CategoryNode, prefix = '', depth = 1): Place[] => [
  { id: category.id, label: `${prefix}${category.name}`, color: category.color, depth },
  ...children.flatMap((child) => places(child, depth === 1 ? '' : `${prefix}${category.name} › `, depth + 1)),
];

const Selected = () => <Check size={20} strokeWidth={3} aria-hidden="true" className="shrink-0" />;

const CHIP = 'flex min-h-touch max-w-full items-center gap-1.5 rounded-full px-4 text-body font-medium';
const CHIP_ON = 'bg-[rgb(var(--color-text-primary))] text-[rgb(var(--sheet,var(--color-background)))]';
const CHIP_OFF = 'bg-[rgb(var(--sheet,var(--color-background)))] text-[rgb(var(--color-text-primary))]';
const NAME_INPUT = 'no-input-chrome w-full bg-transparent font-hero text-title font-bold tracking-[-0.03em] text-inherit placeholder:text-inherit placeholder:opacity-80 focus:outline-none';
const SAVE = `min-h-[48px] flex-1 rounded-full text-body font-semibold disabled:opacity-60 ${CHIP_ON}`;

/** Sous-catégorie, saisie dans le bloc de sa racine : elle prend la couleur de son parent, comme dans « Gérer les catégories ». */
const NewSubcategory: React.FC<{ parents: Place[]; within: Place; onCreated: (id: string) => void; onCancel: () => void }> = ({ parents, within, onCreated, onCancel }) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const create = useCreateCategory();
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState(within.id);
  const parent = parents.find((place) => place.id === parentId) ?? parents[0];
  const ready = name.trim().length >= 2 && !create.isPending;
  return (
    <form
      className="px-4 pb-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Un portail remonte ses évènements React : la fiche du dessous s'enregistrerait.
        e.stopPropagation();
        if (ready) create.mutate({ name: name.trim(), color: hexOf(parent.color), parentId: parent.id }, { onSuccess: (created) => onCreated(created.id) });
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('categorySheet.subName')}
        placeholder={t('categorySheet.subName')}
        enterKeyHint="done"
        className={`${NAME_INPUT} min-h-touch`}
      />
      {parents.length > 1 && (
        <div role="group" aria-label={t('categorySheet.inside')} className="mt-1.5 flex flex-wrap items-center gap-2">
          <span aria-hidden="true" className="text-body font-medium">{t('categorySheet.inside')}</span>
          {parents.map((place) => (
            <button key={place.id} type="button" aria-pressed={place === parent} onClick={() => setParentId(place.id)} className={`${CHIP} ${place === parent ? CHIP_ON : CHIP_OFF}`}>
              <span className="truncate">{place.label}</span>
            </button>
          ))}
        </div>
      )}
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={onCancel} className={`${CHIP} ${CHIP_OFF} min-h-[48px]`}>{tCommon('actions.cancel')}</button>
        <button type="submit" disabled={!ready} className={SAVE}>{t('categorySheet.save')}</button>
      </div>
    </form>
  );
};

const HOLD_MS = 450;

/**
 * Toucher choisit, maintenir ouvre la sous-catégorie. Clavier : Menu ou Maj+F10
 * (`contextmenu`, qu'Android émet aussi à l'appui long), et le bouton « + ».
 */
function useHold(onTap: () => void, onHold?: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const origin = useRef({ x: 0, y: 0 });
  const held = useRef(false);
  const finger = useRef<HTMLElement | null>(null);
  const cancel = () => { clearTimeout(timer.current); finger.current = null; };
  useEffect(() => () => clearTimeout(timer.current), []);
  const hold = () => {
    // 🔴 Le formulaire remplace les pastilles sous le doigt : sans cela, le lever
    // touche celle qui vient d'apparaître et change le parent. Écouté sur la cible,
    // qui reçoit `touchend` même retirée du document.
    finger.current?.addEventListener('touchend', (e) => e.preventDefault(), { once: true, passive: false });
    cancel();
    held.current = true;
    haptic(15);
    onHold?.();
  };
  return {
    onClick: () => { if (held.current) held.current = false; else onTap(); },
    ...(onHold && {
      'aria-keyshortcuts': 'Shift+F10',
      style: { WebkitTouchCallout: 'none', userSelect: 'none' } as React.CSSProperties,
      onPointerDown: (e: React.PointerEvent) => {
        held.current = false;
        origin.current = { x: e.clientX, y: e.clientY };
        cancel();
        finger.current = e.currentTarget as HTMLElement;
        timer.current = setTimeout(hold, HOLD_MS);
      },
      onPointerMove: (e: React.PointerEvent) => {
        if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > 10) cancel();
      },
      onPointerUp: cancel,
      onPointerCancel: cancel,
      onContextMenu: (e: React.MouseEvent) => { e.preventDefault(); if (!held.current) { hold(); held.current = false; } },
    }),
  };
}

const PlaceChip: React.FC<{ place: Place; chosen: boolean; onPick: () => void; onHold?: () => void }> = ({ place, chosen, onPick, onHold }) => (
  <li className="min-w-0 max-w-full">
    <button type="button" aria-pressed={chosen} {...useHold(onPick, onHold)} className={`${CHIP} ${chosen ? CHIP_ON : CHIP_OFF}`}>
      <span className="truncate">{place.label}</span>
      {chosen && <Check size={16} strokeWidth={3} aria-hidden="true" className="shrink-0" />}
    </button>
  </li>
);

/** Une catégorie : un bloc plein à SA couleur. Ses sous-catégories sont dedans, rien à déplier. */
const CategoryBlock: React.FC<{ node: CategoryNode; selectedId: string; onPick: (id: string) => void; canCreate: boolean }> = ({ node, selectedId, onPick, canCreate }) => {
  const { t } = useT('tasks');
  /** La catégorie qui reçoit la sous-catégorie en cours de saisie. */
  const [within, setWithin] = useState<Place | null>(null);
  const all = places(node);
  const [root, ...below] = all;
  const holdOn = (place: Place) => (canCreate && place.depth < CATEGORY_MAX_DEPTH ? () => setWithin(place) : undefined);
  const rootPress = useHold(() => onPick(root.id), holdOn(root));
  return (
    <li style={paint(root.color)} className="min-w-0 rounded-[24px]">
      <button
        type="button"
        aria-pressed={root.id === selectedId}
        {...rootPress}
        className="flex min-h-[60px] w-full items-center justify-between gap-2 rounded-[24px] px-4 text-left"
      >
        <span className="min-w-0 font-hero text-title font-bold leading-tight tracking-[-0.03em] line-clamp-2 [overflow-wrap:anywhere]">{root.label}</span>
        {root.id === selectedId && <Selected />}
      </button>
      {within ? (
        <NewSubcategory key={within.id} within={within} parents={all.filter((place) => place.depth < CATEGORY_MAX_DEPTH)} onCreated={onPick} onCancel={() => setWithin(null)} />
      ) : (below.length > 0 || canCreate) && (
        <ul className="flex flex-wrap gap-2 px-3 pb-3.5">
          {below.map((place) => (
            <PlaceChip key={place.id} place={place} chosen={place.id === selectedId} onPick={() => onPick(place.id)} onHold={holdOn(place)} />
          ))}
          {canCreate && (
            <li>
              {/* Blanc (demande d'Axel) ; le voile dessous le garde lisible sur l'orange ou le cyan. */}
              <button type="button" aria-label={t('colorModal.addChildTo', { name: root.label })} onClick={() => setWithin(root)} className={`${CHIP} border-[1.5px] border-white bg-black/45 pl-3 text-white`}>
                <Plus size={18} strokeWidth={2.4} aria-hidden="true" />{t('categorySheet.sub')}
              </button>
            </li>
          )}
        </ul>
      )}
    </li>
  );
};

/** Création sur place : le bloc prend la couleur qu'on lui choisit. */
const NewCategory: React.FC<{ onCreated: (id: string) => void }> = ({ onCreated }) => {
  const { t } = useT('tasks');
  const create = useCreateCategory();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0].hex);
  if (!editing) {
    return (
      <button type="button" onClick={() => setEditing(true)} className="mt-2.5 flex min-h-[60px] w-full items-center gap-2 rounded-[24px] bg-[rgb(var(--color-chip-page))] px-4 text-body font-semibold">
        <Plus size={20} strokeWidth={2.4} aria-hidden="true" />{t('categorySheet.create')}
      </button>
    );
  }
  const ready = name.trim().length >= 2 && !create.isPending;
  return (
    <form
      className="mt-2.5 rounded-[24px] p-4 transition-colors duration-200"
      style={paint(color)}
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (ready) create.mutate({ name: name.trim(), color }, { onSuccess: (created) => onCreated(created.id) });
      }}
    >
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        aria-label={t('categorySheet.name')}
        placeholder={t('categorySheet.name')}
        enterKeyHint="done"
        className={NAME_INPUT}
      />
      <div role="group" aria-label={t('categorySheet.color')} className="mt-3 grid grid-cols-8 rounded-[18px] bg-[rgb(var(--sheet,var(--color-background)))] p-1">
        {CATEGORY_COLORS.map(({ name: label, hex }) => (
          <button key={hex} type="button" aria-label={t(`categorySheet.colors.${label}`)} aria-pressed={hex === color} onClick={() => setColor(hex)} className="flex h-11 items-center justify-center">
            <span className="flex size-8 items-center justify-center rounded-full" style={paint(hex)}>
              {hex === color && <Check size={18} strokeWidth={3} aria-hidden="true" />}
            </span>
          </button>
        ))}
      </div>
      <button type="submit" disabled={!ready} className={`${SAVE} mt-3 w-full`}>
        {t('categorySheet.save')}
      </button>
    </form>
  );
};

/**
 * Le sélecteur de catégorie du téléphone, un seul pour toutes les fiches et le
 * filtre d'Objectifs. Dialogue Radix : il s'ouvre au-dessus d'une fiche, Radix ou maison.
 */
const CategorySheet: React.FC<Props> = ({ open, onClose, categories, selectedId, onPick, emptyLabel, onManage }) => {
  const { t } = useT('tasks');
  const { t: tCommon } = useT('common');
  const filtering = emptyLabel !== undefined;
  const pick = (id: string) => { onClose(); onPick(id); };
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent
        aria-describedby={undefined}
        variant="bottom-sheet"
        showCloseButton={false}
        overlayClassName="z-[10000] bg-black/50 backdrop-blur-none"
        className="m-paper inset-x-0 bottom-0 z-[10001] flex max-h-[88dvh] max-w-none flex-col gap-0 rounded-t-sheet border-0 p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-gutter pb-1 pt-3">
          <DialogTitle className="m-headline-sm text-display">{t('fields.category')}</DialogTitle>
          <TouchTarget aria-label={tCommon('actions.close')} onClick={onClose} className="-mr-2.5"><X size={24} aria-hidden="true" /></TouchTarget>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2.5 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-2" data-scroll-area>
          <button
            type="button"
            aria-pressed={!selectedId}
            onClick={() => pick('')}
            className="mb-2.5 flex min-h-[52px] w-full items-center justify-between gap-2 rounded-[24px] bg-[rgb(var(--color-chip-page))] px-4 text-left text-body font-semibold"
          >
            {emptyLabel ?? tCommon('noCategory')}
            {!selectedId && <Selected />}
          </button>
          <ul className="grid gap-2.5">
            {treeOf(categories).map((node) => <CategoryBlock key={node.category.id} node={node} selectedId={selectedId} onPick={pick} canCreate={!filtering} />)}
          </ul>
          {!filtering && <NewCategory onCreated={pick} />}
          {onManage && (
            <button type="button" onClick={() => { onClose(); onManage(); }} className="mt-2.5 flex min-h-[52px] w-full items-center gap-2 px-4 text-body font-semibold text-[rgb(var(--color-accent))]">
              <Settings2 size={20} aria-hidden="true" />{t('categorySheet.manage')}
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default CategorySheet;
