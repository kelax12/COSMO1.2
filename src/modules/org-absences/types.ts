// ORG-ABSENCES : types (lot 9, mig. 275). Une absence, c'est deux jours inclusifs, sans motif (RGPD).

export interface OrgAbsence {
  id: string;
  orgId: string;
  userId: string;
  /** Jours 'YYYY-MM-DD', inclusifs. */
  startDay: string;
  endDay: string;
  /** Relais demandé aux administrateurs (ISO), null sans demande en attente. */
  coverRequestedAt: string | null;
}

/** Un relais décidé, appliqué à « Valider ». */
export type CoverChange =
  | { kind: 'task' | 'project'; id: string; action: 'reassign'; to: string }
  | { kind: 'task'; id: string; action: 'postpone'; day: string };

export interface SaveAbsenceInput {
  /**
   * L'absence telle que lue à l'ouverture de la fenêtre ; absente : création.
   * Si elle a changé depuis, l'écriture est refusée (`absence_changed`).
   */
  saved?: Pick<OrgAbsence, 'id' | 'startDay' | 'endDay' | 'coverRequestedAt'>;
  userId: string;
  startDay: string;
  endDay: string;
  changes: CoverChange[];
  /** Pose (true) ou clôt (false) la demande aux administrateurs. */
  requestCover: boolean;
}

/** Une ligne à couvrir : une tâche ou un projet dont la personne est responsable. */
export interface CoverItem {
  /** `task:<id>` ou `project:<id>`. */
  key: string;
  kind: 'task' | 'project';
  id: string;
  name: string;
  projectId: string;
  /** Jour de l'échéance. */
  day: string;
  overdue: boolean;
  /** Les autres assignés de la tâche. */
  others: string[];
}
