import type { ActivityType } from '../../generated/prisma/client.js';
import type { RecordType } from '../access/linked-records.js';

/** Whoever logged an activity may edit or delete it this long (decisions). */
export const EDIT_WINDOW_HOURS = 24;

export const MAX_SUBJECT_LENGTH = 200;
export const MAX_BODY_LENGTH = 5000;
export const MIN_REASON_LENGTH = 3;
export const MAX_REASON_LENGTH = 500;

/** "When it happened" may run ahead of the server clock by this much. */
export const CLOCK_SKEW_MS = 60_000;

/** An activity with what the timeline and the access checks need. */
export interface ActivityRow {
  id: string;
  type: ActivityType;
  subject: string | null;
  body: string | null;
  occurredAt: Date;
  createdAt: Date;
  createdById: string;
  authorFirstName: string;
  authorLastName: string;
  recordType: RecordType | null;
  recordId: string | null;
}

/** What a deal page also shows: its client's activities since it began. */
export interface DealClientWindow {
  clientId: string;
  since: Date;
}
