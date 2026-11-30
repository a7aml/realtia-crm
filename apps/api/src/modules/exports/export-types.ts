import { REPORT_TYPES } from '../reports/report-tables.js';

/** What can be exported: every report table, and the audit log (admins). */
export const EXPORT_TYPES = [...REPORT_TYPES, 'audit-log'] as const;
export type ExportType = (typeof EXPORT_TYPES)[number];

export const AUDIT_LOG_EXPORT = 'audit-log';

/** Filters only the audit log export takes (audit-log.md §6). */
export const AUDIT_FILTER_KEYS = [
  'actorId',
  'entityType',
  'action',
  'entityId',
] as const;
/** Filters only report exports take (reports.md §1). */
export const REPORT_ONLY_FILTER_KEYS = ['agentId', 'dealType'] as const;
