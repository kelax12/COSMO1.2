// ORG-ABSENCES : implémentation DÉMO (localStorage), mêmes refus que
// `save_org_absence` (mig. 275). L'utilisateur de démo est administrateur :
// aucun refus de droit à rejouer. Tout est validé AVANT la première écriture.
import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { DEMO_USER_ID } from '@/modules/team-projects/local.seed';
import type { TeamTask } from '@/modules/team-projects';
import { LocalStorageOrgTeamsRepository } from '@/modules/org-teams/local.repository';
import { LocalStorageOrganizationsRepository } from '@/modules/organizations/local.repository';
import { isMemberActive } from '@/modules/organizations/types';
import { deadlineDayKey } from '@/lib/deadline';
import { todayKeyInTz } from '@/lib/timezone';
import { makeApiError } from '@/lib/normalizeApiError';
import { safeGetItem, safeSetItem, writeJsonOrThrow } from '@/lib/safe-json';
import { ABSENCE_MAX_CHANGES, ORG_ABSENCES_STORAGE_KEY } from './constants';
import { isValidPeriod, overlaps, projectNeedsCover, taskNeedsCover } from './cover';
import { seesProject, type ReplacementContext } from './replacement';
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

/** Ce qu'il faut lire pour juger un relais, comme la base le fait. */
type Decor = Pick<ReplacementContext, 'members' | 'teamMembers' | 'projects' | 'projectMembers' | 'projectTeams'> & { tasks: TeamTask[] };

/** Le projet de l'élément, s'il est toujours à couvrir pour cette absence. */
function projectToCover(change: CoverChange, input: SaveAbsenceInput, { tasks, projects }: Decor): string | undefined {
  if (change.kind === 'task') {
    return tasks.find((t) => t.id === change.id && !t.completed && t.assigneeIds.includes(input.userId)
      && taskNeedsCover(deadlineDayKey(t.deadline), input, todayKeyInTz()))?.projectId;
  }
  return projects.find((p) => p.id === change.id && !p.archivedAt && p.status !== 'done' && p.ownerId === input.userId
    && projectNeedsCover(p.dueDate ?? '', input))?.id;
}

function assertChange(change: CoverChange, input: SaveAbsenceInput, decor: Decor): void {
  const target = change.action === 'reassign' ? decor.members.find((m) => m.userId === change.to) : undefined;
  if (change.action === 'reassign' && (!target || !isMemberActive(target) || change.to === input.userId)) {
    throw makeApiError('invalid_target');
  }
  if (change.action === 'postpone' && change.day <= input.endDay) throw makeApiError('invalid_input');
  const projectId = projectToCover(change, input, decor);
  if (!projectId) throw makeApiError('absence_stale_item');
  if (target && !seesProject(decor, target, projectId)) throw makeApiError('absence_target_blind');
}

/** L'absence modifiée, si elle est encore telle qu'à l'ouverture de la fenêtre. */
function assertUnchanged(input: SaveAbsenceInput, current: OrgAbsence | undefined): void {
  const { saved } = input;
  if (!saved) return;
  if (!current) throw makeApiError('not_found');
  if (current.startDay !== saved.startDay || current.endDay !== saved.endDay
    || current.coverRequestedAt !== saved.coverRequestedAt) throw makeApiError('absence_changed');
}

export class LocalStorageOrgAbsencesRepository implements IOrgAbsencesRepository {
  private readonly work = new LocalStorageTeamProjectsRepository();
  private readonly teams = new LocalStorageOrgTeamsRepository();
  private readonly orgs = new LocalStorageOrganizationsRepository();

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
    const previous = input.saved && all.find((a) => a.id === input.saved?.id && a.orgId === orgId && a.userId === input.userId);
    if (!isValidPeriod(input) || input.changes.length > ABSENCE_MAX_CHANGES) throw makeApiError('invalid_input');
    if (all.some((a) => a.orgId === orgId && a.userId === input.userId && a.id !== input.saved?.id && overlaps(a, input))) {
      throw makeApiError('absence_overlap');
    }
    assertUnchanged(input, previous);
    const decor = await this.readDecor(orgId);
    for (const change of input.changes) assertChange(change, input, decor);

    const saved: OrgAbsence = {
      id: previous?.id ?? crypto.randomUUID(), orgId, userId: input.userId,
      startDay: input.startDay, endDay: input.endDay,
      coverRequestedAt: input.requestCover ? previous?.coverRequestedAt ?? new Date().toISOString() : null,
    };
    writeAbsences([...all.filter((a) => a.id !== saved.id), saved]);
    for (const change of input.changes) await this.apply(change, input.userId, decor.tasks);
    return saved.id;
  }

  private async readDecor(orgId: string): Promise<Decor> {
    const [tasks, projects, projectMembers, projectTeams, teamMembers, members] = await Promise.all([
      this.work.getTasks(orgId), this.work.getProjects(orgId), this.work.getProjectMembers(orgId),
      this.work.getProjectTeams(orgId), this.teams.getTeamMembers(orgId), this.orgs.getMembers(orgId),
    ]);
    return { tasks, projects, projectMembers, projectTeams, teamMembers, members };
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
    const all = readAbsences();
    if (!all.some((a) => a.id === absenceId)) throw makeApiError('not_found');
    writeAbsences(all.filter((a) => a.id !== absenceId));
  }
}
