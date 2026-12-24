// ═══════════════════════════════════════════════════════════════════
// TEAM-OKRS MODULE - Repository Interface
// ═══════════════════════════════════════════════════════════════════

import type { ProjectHealth } from './execution.types';
import type {
  TeamOKR,
  CreateTeamOKRInput,
  EditTeamOKRInput,
  UpdateTeamKRInput,
  TrashedTeamOKR,
} from './types';

export interface ITeamOKRsRepository {
  getAll(orgId: string): Promise<TeamOKR[]>;
  create(orgId: string, input: CreateTeamOKRInput): Promise<TeamOKR>;
  /** Entière ou refusée : aucune moitié d'édition ne reste en base. */
  update(okrId: string, input: EditTeamOKRInput): Promise<void>;
  /** Déclare la santé (mig. 273) : même droit que `update`. La date vient du serveur. */
  setHealth(okrId: string, health: ProjectHealth): Promise<void>;
  /**
   * Met l'objectif à la CORBEILLE (mig. 193), jamais un DELETE : ses KR, points
   * d'étape et liens de projets disparaissent avec lui et reviennent avec
   * `restore`. Purge définitive à 30 jours.
   */
  remove(okrId: string): Promise<void>;
  /** Objectifs que l'appelant peut restaurer, les plus récents d'abord. */
  getTrash(orgId: string): Promise<TrashedTeamOKR[]>;
  restore(okrId: string): Promise<void>;
  /** Suppression DÉFINITIVE depuis la corbeille — admin seulement. */
  purge(okrId: string): Promise<void>;
  /**
   * `seenValue` : valeur affichée quand la personne a tapé la sienne. Si la base
   * n'a plus celle-là, rien n'est écrit (`kr_value_changed`) : l'avancement
   * d'un collègue ne s'écrase pas en silence.
   */
  updateKeyResult(krId: string, input: UpdateTeamKRInput, seenValue?: number): Promise<void>;
}
