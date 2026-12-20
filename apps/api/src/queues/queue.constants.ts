import type { JobsOptions } from 'bullmq';

/** One queue per domain area (scalability rules §3). */
export const MEDIA_QUEUE = 'media';

export const MediaJobName = {
  DELETE_ASSET: 'delete-asset',
} as const;

/** Scheduled pipeline work: offer expiry, contract lifecycle. */
export const PIPELINE_QUEUE = 'pipeline';

export const PipelineJobName = {
  EXPIRE_OFFERS: 'expire-offers',
  CONTRACT_LIFECYCLE: 'contract-lifecycle',
  REASSIGN: 'reassign',
  AUDIT_RETENTION: 'audit-retention',
  NOTIFICATION_RETENTION: 'notification-retention',
  DOCUMENT_PURGE: 'document-purge',
  TASK_REMINDERS: 'task-reminders',
  MESSAGE_REMINDERS: 'message-reminders',
} as const;

/** A queued reassignment (reassignment.md §3): the job row to run. */
export interface ReassignJobData {
  jobId: string;
  meta: JobMeta;
}

/** CSV exports of report tables (reports.md §4). */
export const EXPORTS_QUEUE = 'exports';

export const ExportJobName = {
  BUILD: 'build-export',
  CLEANUP: 'cleanup-exports',
} as const;

/** A queued export: the Export row to build. */
export interface BuildExportJobData {
  exportId: string;
  meta: JobMeta;
}

/** Personal data requests (pdpa.md): copies, file deletion, upkeep. */
export const PRIVACY_QUEUE = 'privacy';

export const PrivacyJobName = {
  BUILD_COPY: 'build-copy',
  DELETE_FILES: 'delete-files',
  MAINTENANCE: 'maintenance',
} as const;

/** A queued access copy: the PrivacyRequest row to build. */
export interface BuildCopyJobData {
  requestId: string;
  meta: JobMeta;
}

/** Private files to delete after an erasure committed (pdpa.md §3). */
export interface DeleteFilesJobData {
  storageKeys: string[];
  meta: JobMeta;
}

/** pdpa.md: expired copies, old rows and due reminders, daily (04:15). */
export const PRIVACY_MAINTENANCE_CRON = '15 4 * * *';

/** reports.md §4: expired files are removed daily (03:30 agency time). */
export const EXPORT_CLEANUP_CRON = '30 3 * * *';

/** contracts.md decisions: the rental jobs run once a day (06:00 agency time). */
export const CONTRACT_LIFECYCLE_CRON = '0 6 * * *';

/** ai-assistant.md §6: steps older than 30 days go daily (04:30 agency time). */
export const ASSISTANT_CLEANUP_CRON = '30 4 * * *';

/** audit-log.md §7: old audit rows are pruned daily (04:00 agency time). */
export const AUDIT_RETENTION_CRON = '0 4 * * *';

/** notifications.md §5: old notifications are pruned daily (04:30 agency time). */
export const NOTIFICATION_RETENTION_CRON = '30 4 * * *';

/** documents.md §4: files deleted 30 days ago are purged daily (05:00 agency time). */
export const DOCUMENT_PURGE_CRON = '0 5 * * *';

/** tasks.md §5: the morning task reminder (08:00 agency time). */
export const TASK_REMINDERS_CRON = '0 8 * * *';

/** messages.md §4: unread messages are checked every 15 minutes. */
export const MESSAGE_REMINDERS_EVERY_MS = 15 * 60_000;

/** offers.md decisions: the expiry job runs every 15 minutes. */
export const EXPIRE_OFFERS_EVERY_MS = 15 * 60_000;

/** Assistant turns (docs/adr/0011-ai-assistant.md): one job per agent message. */
export const ASSISTANT_QUEUE = 'assistant';

export const AssistantJobName = {
  RUN_TURN: 'run-turn',
  CLEANUP: 'cleanup',
} as const;

/** The conversation whose newest agent message gets an answer. */
export interface RunTurnJobData {
  conversationId: string;
  userId: string;
  /** The agent's IP, for the audit rows the turn's tools write. */
  ipAddress: string | null;
  meta: JobMeta;
}

/**
 * A turn may write (book a viewing, create a task), so a failed one is never
 * retried: it ends with "Assistant unavailable" instead (ADR 0011).
 */
export const ASSISTANT_JOB_OPTIONS: JobsOptions = {
  attempts: 1,
  removeOnComplete: 1_000,
  removeOnFail: 5_000,
};

/** Carried by every job so worker logs share the request's id. */
export interface JobMeta {
  correlationId: string | null;
}

export interface DeleteAssetJobData {
  storageKey: string;
  meta: JobMeta;
}

const KEEP_COMPLETED_JOBS = 1_000;
const KEEP_FAILED_JOBS = 5_000;

/** Retries with exponential backoff; finished jobs are trimmed so Redis stays small. */
export const DEFAULT_JOB_OPTIONS: JobsOptions = {
  attempts: 5,
  backoff: { type: 'exponential', delay: 2_000 },
  removeOnComplete: KEEP_COMPLETED_JOBS,
  removeOnFail: KEEP_FAILED_JOBS,
};
