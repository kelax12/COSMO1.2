import { FolderKanban, LayoutDashboard, ListTodo, UsersRound } from 'lucide-react';
import { OkrIcon } from '@/components/icons/cosmo-icons';
import type { TuileRangee } from '../HeroTileRow';

/**
 * Les cinq tuiles : les icônes de la barre latérale entreprise (`org-sections.ts`),
 * dans l'ordre de l'app, toutes en bleu COSMO (seule couleur du mode
 * entreprise), le centre un ton plus clair.
 */
export const TUILES: TuileRangee[] = [
  { cle: 'overview', Icone: LayoutDashboard, fond: 'bg-cosmo-500 ring-white/10' },
  { cle: 'tasks', Icone: ListTodo, fond: 'bg-cosmo-500 ring-white/10' },
  { cle: 'okr', Icone: OkrIcon, fond: 'bg-cosmo-400 ring-cosmo-300/40' },
  { cle: 'projects', Icone: FolderKanban, fond: 'bg-cosmo-500 ring-white/10' },
  { cle: 'teams', Icone: UsersRound, fond: 'bg-cosmo-500 ring-white/10' },
];
