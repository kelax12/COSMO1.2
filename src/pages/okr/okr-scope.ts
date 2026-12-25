import type { KeyOf } from '@/i18n/catalog';
import type { CategoryFilterProps } from './CategoryFilterMenu';

export type OKRScope = 'all' | 'perso' | 'entreprise';

export const SCOPES: OKRScope[] = ['all', 'perso', 'entreprise'];
/** Table plutôt qu'une clé construite : le scanner i18n lit des clés entières. */
export const SCOPE_LABEL_KEY: Record<OKRScope, KeyOf<'okr'>> = {
  all: 'filters.scopeAll',
  perso: 'filters.scopePerso',
  entreprise: 'filters.scopeEntreprise',
};

export interface OKRFilterBarProps extends CategoryFilterProps {
  query: string;
  onQuery: (q: string) => void;
  /** Absent = aucune organisation : le sélecteur de portée n'a rien à trier. */
  scope?: OKRScope;
  onScope?: (scope: OKRScope) => void;
}
