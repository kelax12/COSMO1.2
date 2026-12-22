// ORG-ABSENCES : implémentation DÉMO (localStorage), mêmes refus que
// `save_org_absence` (mig. 275). L'utilisateur de démo est administrateur :
// aucun refus de droit à rejouer. Tout est validé AVANT la première écriture.
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { DEMO_USER_ID } from '@/modules/team-projects/local.seed';
import type { TeamProject, TeamTask } from '@/modules/team-projects';
import { makeApiError } from '@/lib/normalizeApiError';
import { safeGetItem, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { ABSENCE_MAX_CHANGES, ORG_ABSENCES_STORAGE_KEY } from './constants';
import { isValidPeriod, overlaps } from './cover';
import { seedAbsences } from './local.seed';
import type { IOrgAbsencesRepository } from './repository';
import type { CoverChange, OrgAbsence, SaveAbsenceInput } from './types';

const readAbsences = (): OrgAbsence[] => {
  const raw = safeGetItem(ORG_ABSENCES_STORAGE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as OrgAbsence[];
    } catch {
      // Clé corrompue : on repart du jeu d'exemple.
    }
  }
  const seeded = seedAbsences();
  safeSetItem(ORG_ABSENCES_STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
};

const writeAbsences = (absences: OrgAbsence[]) => writeJsonOrThrow(ORG_ABSENCES_STORAGE_KEY, absences);

function assertChange(change: CoverChange, input: SaveAbsenceInput, tasks: TeamTask[], projects: TeamProject[]): void {
  if (change.action === 'reassign' && change.to === input.userId) throw makeApiError('invalid_target');
  if (change.action === 'postpone' && change.day <= input.endDay) throw makeApiError('invalid_input');
  const open = change.kind === 'task'
    ? tasks.some((t) => t.id === change.id && !t.completed && t.assigneeIds.includes(input.userId))
    : projects.some((p) => p.id === change.id && !p.archivedAt && p.status !== 'done' && p.ownerId === input.userId);
  if (!open) throw makeApiError('absence_stale_item');
}

export class LocalStorageOrgAbsencesRepository implements IOrgAbsencesRepository {
  private readonly work = new LocalStorageTeamProjectsRepository();

  async getAbsences(orgId: string): Promise<OrgAbsence[]> {
    return readAbsences()
      .filter((a) => a.orgId === orgId)
      .sort((a, b) => a.startDay.localeCompare(b.startDay));
  }

  async getMyAbsences(): Promise<OrgAbsence[]> {
    return readAbsences().filter((a) => a.userId === DEMO_USER_ID);
  }

  async saveAbsence(orgId: string, input: SaveAbsenceInput): Promise<string> {
    const all = readAbsences();
    const previous = input.id ? all.find((a) => a.id === input.id && a.orgId === orgId) : undefined;
    if (input.id && !previous) throw makeApiError('not_found');
    if (!isValidPeriod(input) || input.changes.length > ABSENCE_MAX_CHANGES) throw makeApiError('invalid_input');
    if (all.some((a) => a.orgId === orgId && a.userId === input.userId && a.id !== input.id && overlaps(a, input))) {
      throw makeApiError('absence_overlap');
    }
    const [tasks, projects] = await Promise.all([this.work.getTasks(orgId), this.work.getProjects(orgId)]);
    for (const change of input.changes) assertChange(change, input, tasks, projects);

    const saved: OrgAbsence = {
      id: previous?.id ?? crypto.randomUUID(), orgId, userId: input.userId,
      startDay: input.startDay, endDay: input.endDay,
      coverRequestedAt: input.requestCover ? previous?.coverRequestedAt ?? new Date().toISOString() : null,
    };
    writeAbsences([...all.filter((a) => a.id !== saved.id), saved]);
    for (const change of input.changes) await this.apply(change, input.userId, tasks);
    return saved.id;
  }

  private async apply(change: CoverChange, absentId: string, tasks: TeamTask[]): Promise<void> {
    if (change.action === 'postpone') {
      await this.work.updateTask(change.id, { deadline: change.day });
    } else if (change.kind === 'project') {
      await this.work.updateProject(change.id, { ownerId: change.to });
    } else {
      const others = tasks.find((t) => t.id === change.id)?.assigneeIds ?? [];
      await this.work.updateTask(change.id, {
        assigneeIds: [...others.filter((id) => id !== absentId && id !== change.to), change.to],
      });
    }
  }

  async deleteAbsence(absenceId: string): Promise<void> {
    writeAbsences(readAbsences().filter((a) => a.id !== absenceId));
  }
}
