// ═══════════════════════════════════════════════════════════════════
// Projets épinglés et récents : ce que la page, la barre et la palette en lisent
// ═══════════════════════════════════════════════════════════════════
import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { useTeamProjects } from '@/modules/team-projects';
import { buildOrgLink, readEntityParam } from './deep-link.helpers';
import { projectColor } from './team-projects.helpers';
import { recordRecent, useOrgPins } from './org-pins';
import type { OrgShortcut } from './org-sections';

/**
 * Note comme récente toute ouverture de projet par l'URL (`?project=`, que la
 * palette, « Mes projets » et la barre émettent). Monté par la page, présente
 * sur ordinateur comme sur mobile.
 */
export const useRecordRecentProject = (orgId: string, userId: string | undefined, section: string): void => {
  const [searchParams] = useSearchParams();
  const opened = section === 'projects' ? readEntityParam(searchParams, 'project') : null;
  useEffect(() => {
    if (userId && opened) recordRecent(orgId, userId, opened);
  }, [orgId, userId, opened]);
};

/**
 * Raccourcis de projet : les épinglés (la barre), les récents (la palette), et
 * le projet ouvert s'il n'est pas épinglé (pour l'épingler d'un clic).
 */
export const useProjectShortcuts = (orgId: string | undefined, userId: string | undefined) => {
  const { data: projects = [] } = useTeamProjects(orgId);
  const { pinned, recent, toggle } = useOrgPins(orgId, userId);
  const [searchParams] = useSearchParams();
  const openedId = readEntityParam(searchParams, 'project');

  return useMemo(() => {
    // Un projet archivé ou devenu invisible ne s'affiche pas, sans être retiré
    // de la liste : il revient s'il est restauré.
    const byId = new Map(projects.filter((p) => !p.archivedAt).map((p) => [p.id, p]));
    const toShortcuts = (ids: string[]): OrgShortcut[] => ids.flatMap((id) => {
      const p = byId.get(id);
      return p
        ? [{ id: p.id, label: p.name, dotClass: projectColor(p.color).dot, href: buildOrgLink('projects', { project: p.id }) }]
        : [];
    });
    return {
      pinned: toShortcuts(pinned),
      recent: toShortcuts(recent),
      pinnable: openedId && !pinned.includes(openedId) ? toShortcuts([openedId])[0] : undefined,
      toggle,
    };
  }, [projects, pinned, recent, openedId, toggle]);
};
