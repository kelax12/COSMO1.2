import React, { useState } from 'react';
import { Calendar, Check, CheckSquare, MoreHorizontal } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { KeyResult } from '@/modules/okrs';
import { formatNumber } from '@/i18n/format';
import { useT } from '@/i18n/useT';
import { krRatio, parseKrInput } from './okr-board-logic';

interface Props {
  kr: KeyResult;
  onValue: (value: number) => void;
  onAddToAgenda: () => void;
  onAddToTodo: () => void;
}

/**
 * Un résultat clé : titre, nombre réalisé à saisir, barre pleine largeur.
 * La saisie s'écrit en quittant le champ ou sur Entrée, jamais à chaque
 * frappe : taper « 90 » journaliserait sinon 9 puis 81 unités.
 */
const OKRKeyResultRow: React.FC<Props> = ({ kr, onValue, onAddToAgenda, onAddToTodo }) => {
  const { t } = useT('okr');
  const [draft, setDraft] = useState<string | null>(null);
  const ratio = krRatio(kr);

  const commit = () => {
    const value = draft === null ? null : parseKrInput(draft);
    if (value !== null && value !== kr.currentValue) onValue(value);
    setDraft(null);
  };

  return (
    <li className="py-4">
      <div className="flex items-center gap-3">
        {ratio >= 1 && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[rgb(var(--color-accent-solid))] text-[rgb(var(--color-accent-solid-foreground))]">
            <Check size={13} strokeWidth={3} aria-hidden="true" />
            <span className="sr-only">{t('card.reached')}</span>
          </span>
        )}
        <span className="min-w-0 flex-1 break-words text-body text-[rgb(var(--color-text-primary))]">{kr.title}</span>
        <span className="flex shrink-0 items-center gap-2 text-sm text-[rgb(var(--color-text-secondary))]">
          <input
            type="number"
            min={0}
            step="any"
            aria-label={t('card.progressOf', { title: kr.title, target: kr.targetValue })}
            value={draft ?? kr.currentValue}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
              if (e.key === 'Escape') setDraft(null);
            }}
            className="h-9 w-16 rounded-lg border border-[rgb(var(--color-border))] bg-[rgb(var(--color-surface))] px-2 text-center text-body tabular-nums text-[rgb(var(--color-text-primary))] focus:outline-none focus:ring-2 focus:ring-[rgb(var(--color-accent))] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          />
          <span className="max-w-[10rem] truncate tabular-nums xl:w-32">/ {formatNumber(kr.targetValue)}{kr.unit ? ` ${kr.unit}` : ''}</span>
        </span>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={t('card.krActions', { title: kr.title })}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-[rgb(var(--color-text-muted))] transition-colors hover:bg-[rgb(var(--color-hover))] hover:text-[rgb(var(--color-text-primary))]"
          >
            <MoreHorizontal size={18} aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={onAddToAgenda}>
              <Calendar size={16} aria-hidden="true" />{t('board.addToAgenda')}
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={onAddToTodo}>
              <CheckSquare size={16} aria-hidden="true" />{t('board.addToTodo')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-[3px] bg-[rgb(var(--color-accent)/0.16)]" aria-hidden="true">
        <div
          className="h-full rounded-[3px] bg-[rgb(var(--color-accent-solid))] transition-[width] duration-500 motion-reduce:transition-none"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </li>
  );
};

export default OKRKeyResultRow;
