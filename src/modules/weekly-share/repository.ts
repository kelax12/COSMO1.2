import type { PublicWeeklyShare, PublishWeeklyShareInput, WeeklyShareSettings } from './types';

export interface IWeeklyShareRepository {
  /** La ligne de l'auteur, ou null s'il n'a jamais rien publié. */
  getMine(): Promise<WeeklyShareSettings | null>;
  /** Active le partage et publie l'instantané de la semaine (et son image). */
  publish(input: PublishWeeklyShareInput): Promise<WeeklyShareSettings>;
  /** Coupe le partage et tire un nouveau jeton : l'ancien lien meurt. */
  revoke(): Promise<void>;
  /** Lecture publique par jeton : null si inconnu ou révoqué (aucun oracle). */
  getPublic(token: string): Promise<PublicWeeklyShare | null>;
}
