import type { LucideIcon } from 'lucide-react';
import { BarChart3, ClipboardCheck, FileText, FolderKanban, LayoutDashboard, ListTodo, Network, Settings, Users, UsersRound } from 'lucide-react';
import { OkrIcon } from '@/components/icons/cosmo-icons';
import type { KeyOf } from '@/i18n/catalog';
import type { OrgSectionSegment } from './deep-link.helpers';

/** Une destination de l'espace entreprise. `billing` n'en est pas une (cf. plus bas). */
export type OrgSection = 'overview' | OrgSectionSegment;

export interface OrgSectionDef {
  id: OrgSection;
  labelKey: KeyOf<'org'>;
  Icon: LucideIcon;
  /** Masquée de la navigation ; la route reste servie (`/entreprise/<id>`). */
  hidden?: boolean;
}

/**
 * Sections de la navigation entreprise, dans l'ordre d'affichage.
 *
 * Libellés = CLÉS : cette constante est évaluée au premier import, y écrire du
 * texte figerait la navigation en français pour toute la session.
 *
 * ⚠️ `billing` n'est PAS une entrée : la facturation ne concerne qu'un seul
 * compte sur toute l'organisation, elle ne mérite pas une place permanente dans
 * une barre que tout le monde lit. Elle reste une route (`/entreprise/billing`,
 * URL de retour de Stripe) atteinte depuis Paramètres, Forfait.
 */
export const ORG_SECTIONS: OrgSectionDef[] = [
  { id: 'overview', labelKey: 'tabs.overview', Icon: LayoutDashboard },
  { id: 'tasks', labelKey: 'tabs.tasks', Icon: ListTodo },
  { id: 'projects', labelKey: 'tabs.projects', Icon: FolderKanban },
  { id: 'okr', labelKey: 'tabs.okr', Icon: OkrIcon },
  // Une entrée, deux vues : Équipes (`teams`) et Personnes (`members`), chacune à son adresse (`OrgTeamsViews`).
  { id: 'teams', labelKey: 'tabs.teams', Icon: UsersRound },
  { id: 'members', labelKey: 'tabs.teams', Icon: Users, hidden: true },
  // Rapports d'activité (mig. 202) : visible de qui peut en lire au moins un (`canSeeReports`).
  { id: 'reports', labelKey: 'tabs.reports', Icon: FileText },
  { id: 'settings', labelKey: 'tabs.settings', Icon: Settings },
  // Statistiques collectives : hors de la navigation, code et route conservés.
  { id: 'stats', labelKey: 'tabs.stats', Icon: BarChart3, hidden: true },
  // Revue de la semaine : aucune entrée de navigation, on y vient par « À décider ».
  { id: 'review', labelKey: 'tabs.review', Icon: ClipboardCheck, hidden: true },
  // Organigramme retiré (mig. 229) : `/entreprise/pyramid` renvoie sur l'Aperçu. Code conservé, non monté.
  { id: 'pyramid', labelKey: 'tabs.pyramid', Icon: Network, hidden: true },
];

/** L'entrée de navigation allumée quand cette section est servie (Personnes vit sous Équipes). */
export const navEntryOf = (section: string): string => (section === 'members' ? 'teams' : section === 'review' ? 'overview' : section);

/** Une entrée prête à peindre (`useOrgNavItems`), libellé traduit. */
export interface OrgNavItem {
  id: OrgSection;
  label: string;
  Icon: LucideIcon;
  href: string;
}

/** Raccourci vers un projet : épinglé dans la barre, récent dans la palette. */
export interface OrgShortcut {
  id: string;
  label: string;
  /** Classe de pastille de couleur du projet (`projectColor(...).dot`). */
  dotClass: string;
  href: string;
}
