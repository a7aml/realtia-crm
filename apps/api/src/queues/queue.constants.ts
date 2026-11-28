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
} as const;

/** A queued reassignment (reassignment.md §3): the job row to run. */
export interface ReassignJobData {
  jobId: string;
  meta: JobMeta;
}

/** contracts.md decisions: the rental jobs run once a day (06:00 agency time). */
export const CONTRACT_LIFECYCLE_CRON = '0 6 * * *';

/** offers.md decisions: the expiry job runs every 15 minutes. */
export const EXPIRE_OFFERS_EVERY_MS = 15 * 60_000;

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
