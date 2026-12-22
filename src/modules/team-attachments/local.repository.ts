// TEAM-ATTACHMENTS : implémentation DÉMO (localStorage), mêmes refus que la
// mig. 285. L'utilisateur de démo est administrateur : aucun refus de rôle à
// rejouer. Un élément absent ou à la corbeille cache ses liens, comme la RLS.
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { DEMO_USER_ID } from '@/modules/team-projects/local.seed';
import { makeApiError } from '@/lib/normalizeApiError';
import { safeGetItem, safeParseArray, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { MAX_LINKS, MAX_TITLE_LENGTH, TEAM_LINKS_STORAGE_KEY } from './constants';
import { safeHref } from './rules';
import { seedLinks } from './local.seed';
import type { ITeamLinksRepository } from './repository';
import type { AddLinkInput, LinkParent, TeamLink } from './types';

const readLinks = (): TeamLink[] => {
  const stored = safeParseArray<TeamLink>(safeGetItem(TEAM_LINKS_STORAGE_KEY));
  if (stored) return stored;
  const seeded = seedLinks();
  safeSetItem(TEAM_LINKS_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
};

const isOn = ({ kind, id }: LinkParent) => (link: TeamLink) => (kind === 'task' ? link.taskId : link.projectId) === id;

export class LocalStorageTeamLinksRepository implements ITeamLinksRepository {
  private readonly work = new LocalStorageTeamProjectsRepository();

  /** Le projet de l'élément, s'il est visible. */
  private async projectOf(orgId: string, { kind, id }: LinkParent) {
    const [projects, tasks] = await Promise.all([this.work.getProjects(orgId), kind === 'task' ? this.work.getTasks(orgId) : []]);
    const projectId = kind === 'project' ? id : tasks.find((t) => t.id === id)?.projectId;
    return projects.find((p) => p.id === projectId);
  }

  private async visible(links: TeamLink[]): Promise<TeamLink[]> {
    const seen = await Promise.all(links.map((l) =>
      this.projectOf(l.orgId, l.taskId ? { kind: 'task', id: l.taskId } : { kind: 'project', id: l.projectId ?? '' })));
    return links.filter((_, i) => seen[i]);
  }

  async getLinks(parent: LinkParent): Promise<TeamLink[]> {
    return this.visible(readLinks().filter(isOn(parent)));
  }

  async getMyLinks(): Promise<TeamLink[]> {
    return this.visible(readLinks().filter((l) => l.authorId === DEMO_USER_ID));
  }

  async addLink({ orgId, parent, url, title }: AddLinkInput): Promise<TeamLink> {
    const project = await this.projectOf(orgId, parent);
    if (!project || project.archivedAt) throw makeApiError('not_allowed');
    const href = safeHref(url);
    if (!href || (title !== null && (!title.trim() || title.length > MAX_TITLE_LENGTH))) throw makeApiError('invalid_input');
    const all = readLinks();
    if (all.filter(isOn(parent)).length >= MAX_LINKS) throw makeApiError('attachment_limit');
    const link: TeamLink = {
      id: crypto.randomUUID(), orgId, authorId: DEMO_USER_ID, title, url: href, createdAt: new Date().toISOString(),
      taskId: parent.kind === 'task' ? parent.id : null,
      projectId: parent.kind === 'project' ? parent.id : null,
    };
    writeJsonOrThrow(TEAM_LINKS_STORAGE_KEY, [...all, link]);
    return link;
  }

  async removeLink(id: string): Promise<void> {
    const all = readLinks();
    if (!all.some((l) => l.id === id)) throw makeApiError('not_found');
    writeJsonOrThrow(TEAM_LINKS_STORAGE_KEY, all.filter((l) => l.id !== id));
  }
}
