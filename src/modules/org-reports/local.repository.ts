// ═══════════════════════════════════════════════════════════════════
// ORG-REPORTS MODULE - Dépôt de démonstration
// ═══════════════════════════════════════════════════════════════════
//
// En démo, aucun job ne tourne à minuit : les journées sont RECALCULÉES à la
// lecture depuis les données locales, avec les mêmes règles que la mig. 202
// (tâches terminées dans la journée, par projet et par personne ; avancement
// des projets ; KR terminés). Les événements de la démo sont ceux du compte
// perso, pas ceux des membres : le bloc reste vide, comme pour une entreprise
// dont personne n'a posé d'événement professionnel.

import { LocalStorageTeamProjectsRepository } from '@/modules/team-projects/local.repository';
import { LocalStorageOrgTeamsRepository } from '@/modules/org-teams/local.repository';
import { LocalStorageTeamOKRsRepository } from '@/modules/team-okrs/local.repository';
import { LocalStorageOrganizationsRepository } from '@/modules/organizations/local.repository';
import type { IOrgReportsRepository } from './repository';
import type { DailyActivityReport, ReportScope } from './types';
import { addDays, toDayKey } from './aggregate';
import { buildDayPayload } from './build-day';
import { MAX_REPORT_DAYS } from './constants';

export class LocalOrgReportsRepository implements IOrgReportsRepository {
  async getReports(orgId: string, scope: ReportScope, from: string, to: string): Promise<DailyActivityReport[]> {
    const [projects, tasks, teams, teamMembers, okrs, members] = await Promise.all([
      new LocalStorageTeamProjectsRepository().getProjects(orgId),
      new LocalStorageTeamProjectsRepository().getTasks(orgId),
      new LocalStorageOrgTeamsRepository().getTeams(orgId),
      new LocalStorageOrgTeamsRepository().getTeamMembers(orgId),
      new LocalStorageTeamOKRsRepository().getAll(orgId),
      new LocalStorageOrganizationsRepository().getMembers(orgId),
    ]);

    const sources = { projects, tasks, teams, teamMembers, okrs, members };
    const today = toDayKey(new Date());

    const out: DailyActivityReport[] = [];
    // Jamais la journée en cours : elle n'est pas close, le hook la compte en direct.
    for (let day = from, n = 0; day <= to && day < today && n < MAX_REPORT_DAYS; day = addDays(day, 1), n++) {
      out.push({ day, payload: buildDayPayload(day, scope, sources) });
    }
    return out;
  }
}
