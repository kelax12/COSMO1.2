// ORG-ABSENCES : export public (lot 9, mig. 275).
export type { CoverChange, CoverItem, OrgAbsence, SaveAbsenceInput } from './types';
export type { IOrgAbsencesRepository } from './repository';
export { absenceOn, coverItems, firstWorkDayAfter, isValidPeriod, nextAbsence, overlaps, type Period } from './cover';
export { initialChoices, rankReplacements, referenceDay, seesProject, type CoverChoice, type ReplacementContext } from './replacement';
export { isAbsenceOutdated, useAbsenceCoverRequests, useDeleteAbsence, useOpenTaskCounts, useSaveAbsence } from './hooks';
export { useMyAbsences, useOrgAbsences } from './queries';
