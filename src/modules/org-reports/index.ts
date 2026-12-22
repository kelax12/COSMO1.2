// ═══════════════════════════════════════════════════════════════════
// ORG-REPORTS MODULE - Public API
// ═══════════════════════════════════════════════════════════════════

export type {
  ReportScope,
  ReportTask,
  ReportProject,
  ReportKr,
  ReportEvent,
  ReportTeamLine,
  ActivityReportPayload,
  DailyActivityReport,
  AggregatedReport,
} from './types';
export type { IOrgReportsRepository } from './repository';
export { orgReportKeys, MAX_REPORT_DAYS } from './constants';
export { buildDayPayload, withLiveDay, type DaySources } from './build-day';
export {
  aggregateReports,
  groupTasksByProject,
  groupEventsByPerson,
  groupActivityByPerson,
  normalizePayload,
  periodBounds,
  shiftPeriod,
  addDays,
  toDayKey,
  fromDayKey,
  type ReportPeriodKind,
  type TaskGroup,
  type EventGroup,
  type PersonActivity,
} from './aggregate';
export { eventMinutes } from './insights';
export { useActivityReports } from './hooks';
export {
  comparePeriods,
  comparisonWindows,
  previousBounds,
  daysBetween,
  type DayRange,
  type Delta,
  type PeriodComparison,
  type ComparisonWindows,
} from './compare';
export {
  IDLE_DAYS,
  median,
  lateness,
  openTasksInScope,
  blockedTasks,
  pendingValidations,
  idleTasks,
  type Lateness,
  type StuckItem,
  type Journal,
} from './stuck';
