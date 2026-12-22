// ORG-ABSENCES : interface commune démo / production (mig. 275).
// Que des méthodes asynchrones : les deux côtés arrivent par `import()`.
import type { OrgAbsence, SaveAbsenceInput } from './types';

export interface IOrgAbsencesRepository {
  /** Absences lisibles, par jour de début : celles d'un collègue disparaissent une fois passées. */
  getAbsences(orgId: string): Promise<OrgAbsence[]>;
  /** Les siennes, toutes entreprises confondues : export de portabilité. */
  getMyAbsences(): Promise<OrgAbsence[]>;
  /** Absence et relais, tout ou rien. Rend l'identifiant de l'absence. */
  saveAbsence(orgId: string, input: SaveAbsenceInput): Promise<string>;
  /** Ne défait aucun relais déjà enregistré. Lève si rien n'est supprimé. */
  deleteAbsence(absenceId: string): Promise<void>;
}
