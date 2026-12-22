// TEAM-ATTACHMENTS : liens d'exemple. Français de référence, anglais par identifiant.
import { DEMO_ORG_ID, DEMO_USER_ID } from '@/modules/team-projects/local.seed';
import { localizeSeed } from '@/lib/seed-i18n';
import type { TeamLink } from './types';

const TITLES_EN: Record<string, Partial<TeamLink>> = {
  'link-demo-1': { title: 'Homepage mockups' },
  'link-demo-2': { title: 'Signed brief' },
  'link-demo-4': { title: 'Audit checklist' },
};

export const seedLinks = (): TeamLink[] => {
  const at = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
  const base = { orgId: DEMO_ORG_ID, taskId: null, projectId: null };
  return localizeSeed<TeamLink>([
    { ...base, id: 'link-demo-1', projectId: 'tproj-1', authorId: 'friend-1', title: 'Maquettes de la page d’accueil', url: 'https://www.figma.com/', createdAt: at(12) },
    { ...base, id: 'link-demo-2', projectId: 'tproj-1', authorId: DEMO_USER_ID, title: 'Cahier des charges signé', url: 'https://docs.google.com/', createdAt: at(9) },
    { ...base, id: 'link-demo-3', projectId: 'tproj-1', authorId: 'friend-2', title: null, url: 'https://www.notion.so/', createdAt: at(4) },
    { ...base, id: 'link-demo-4', taskId: 'ttask-3', authorId: DEMO_USER_ID, title: 'Grille d’audit', url: 'https://docs.google.com/', createdAt: at(3) },
    { ...base, id: 'link-demo-5', taskId: 'ttask-3', authorId: 'friend-1', title: null, url: 'https://www.w3.org/WAI/WCAG22/quickref/', createdAt: at(2) },
  ], { en: TITLES_EN });
};
