// Lectures sans traduction : une page perso (export, choix de personne) les
// importe d'ici, sans entraîner le catalogue `orgAdmin` des écritures.
import { useQuery } from '@tanstack/react-query';
import { orgAbsenceKeys } from './constants';
import { getOrgAbsencesRepository } from './repository.instance';

/** Absences de l'entreprise. Un échec de lecture ne bloque aucun écran : personne n'est dit absent. */
export const useOrgAbsences = (orgId: string | undefined) =>
  useQuery({
    queryKey: orgAbsenceKeys.list(orgId ?? ''),
    queryFn: () => getOrgAbsencesRepository().getAbsences(orgId as string),
    enabled: !!orgId,
    staleTime: 1000 * 60 * 5,
  });

/** Mes absences, pour l'export de mes données. */
export const useMyAbsences = () =>
  useQuery({
    queryKey: orgAbsenceKeys.mine(),
    queryFn: () => getOrgAbsencesRepository().getMyAbsences(),
    staleTime: 1000 * 60 * 5,
  });
