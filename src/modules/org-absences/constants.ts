// ORG-ABSENCES : clés React Query et de stockage démo.
export const orgAbsenceKeys = {
  all: ['org-absences'] as const,
  mine: () => [...orgAbsenceKeys.all, 'mine'] as const,
  list: (orgId: string) => [...orgAbsenceKeys.all, 'list', orgId] as const,
};

/** Préfixe `cosmo_` : balayée par `clearDemoStorage` à chaque nouvelle démo. */
export const ORG_ABSENCES_STORAGE_KEY = 'cosmo_org_absences';

/** Borne de `save_org_absence`. */
export const ABSENCE_MAX_CHANGES = 200;
