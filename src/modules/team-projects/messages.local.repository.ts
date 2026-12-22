// TEAM-PROJECTS · Chat d'un projet : dépôt démo (localStorage). Interface : `messages.repository.ts`.

import { makeApiError } from '@/lib/normalizeApiError';
import { readJson, writeJsonOrThrow } from '@/lib/safe-json';
import { seedText } from '@/lib/seed-i18n';
import { DEMO_USER_ID, PROJECT_MESSAGE_MAX } from './constants';
import { DEMO_PROJECT_MESSAGES } from './local.seed';
import type { IProjectMessagesRepository, TeamProjectMessage } from './messages.repository';

/** Préfixe `cosmo_` : balayé par `clearDemoStorage` au prochain `loginDemo()`. */
export const TEAM_PROJECT_MESSAGES_STORAGE_KEY = 'cosmo_team_project_messages';

/** Dernière lecture par projet : la démo n'a qu'une personne. */
const READS_KEY = 'cosmo_team_project_reads';
const readReads = (): Record<string, string> => readJson<Record<string, string>>(READS_KEY) ?? {};

const readDemo = (): TeamProjectMessage[] =>
  readJson<TeamProjectMessage[]>(TEAM_PROJECT_MESSAGES_STORAGE_KEY)
  ?? DEMO_PROJECT_MESSAGES.map((m) => ({ ...m, body: seedText(m.body) }));

export class LocalStorageProjectMessagesRepository implements IProjectMessagesRepository {
  async getProjectMessages(projectId: string): Promise<TeamProjectMessage[]> {
    return readDemo().filter((m) => m.projectId === projectId);
  }

  async addProjectMessage(_orgId: string, projectId: string, body: string): Promise<TeamProjectMessage> {
    const text = body.trim().slice(0, PROJECT_MESSAGE_MAX);
    // Code catalogué (`errors.json` § api) : affiché tel quel par le toast du hook.
    if (!text) throw makeApiError('empty_message');
    const msg: TeamProjectMessage = {
      id: `pmsg-${Date.now()}`, projectId, authorId: DEMO_USER_ID, body: text, createdAt: new Date().toISOString(),
    };
    writeJsonOrThrow(TEAM_PROJECT_MESSAGES_STORAGE_KEY, [...readDemo(), msg]);
    return msg;
  }

  async deleteProjectMessage(id: string): Promise<void> {
    writeJsonOrThrow(TEAM_PROJECT_MESSAGES_STORAGE_KEY, readDemo().filter((m) => m.id !== id));
  }

  // Mêmes règles que les fonctions de la mig. 274.
  async getUnreadCount(projectId: string): Promise<number> {
    const since = readReads()[projectId] ?? '';
    const unread = readDemo().filter((m) =>
      m.projectId === projectId && m.authorId !== DEMO_USER_ID && m.createdAt > since);
    return Math.min(unread.length, 100);
  }

  async markRead(projectId: string, upTo: string): Promise<void> {
    const reads = readReads();
    const now = new Date().toISOString();
    const next = upTo > now ? now : upTo;
    if (next > (reads[projectId] ?? '')) writeJsonOrThrow(READS_KEY, { ...reads, [projectId]: next });
  }
}
