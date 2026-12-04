import { DocumentType } from '../../generated/prisma/client.js';

import type { LinkedRecord } from '../access/linked-records.js';

export { RECORD_TYPES, type RecordType } from '../access/linked-records.js';
import type { RecordType } from '../access/linked-records.js';

/** Only the record's agent and admins see these (documents.md §2). */
export const SENSITIVE_TYPES: readonly DocumentType[] = [
  DocumentType.IDENTITY,
  DocumentType.TITLE_DEED,
  DocumentType.FINANCIAL,
];

/** At most this many live documents per record (§1). */
export const MAX_DOCUMENTS_PER_RECORD = 50;

/** A deleted document can be restored, and its file is kept, this long (§4). */
export const RESTORE_WINDOW_DAYS = 30;

/** Longest display name kept for a file. */
export const MAX_FILE_NAME_LENGTH = 120;

/** A record as documents see it (owner, readers). */
export type RecordRow = LinkedRecord;

/** A document with what the lists and the access checks need. */
export interface DocumentRow {
  id: string;
  type: DocumentType;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  contractFile: boolean;
  createdAt: Date;
  deletedAt: Date | null;
  uploadedById: string;
  uploaderFirstName: string;
  uploaderLastName: string;
  /** Uploaded by a portal client (client-portal.md §3). */
  uploaderIsClient: boolean;
  recordType: RecordType | null;
  recordId: string | null;
  recordLabel: string | null;
  recordAgentProfileId: string | null;
  recordAgentUserId: string | null;
  recordAgentFirstName: string | null;
  recordAgentLastName: string | null;
  recordDeleted: boolean;
  sharedListing: boolean;
  listingAgentId: string | null;
  /** The property the file is on, or the deal's property. */
  propertyTitle: string | null;
}

/** The documents filters (§3), after validation. */
export interface DocumentFilter {
  /** One record's documents (its page), or null for the documents pages. */
  record: { type: RecordType; id: string } | null;
  type: DocumentType | null;
  recordType: RecordType | null;
  /** The record's agent (user id), admins only. */
  agentUserId: string | null;
  uploadedById: string | null;
  start: Date | null;
  end: Date | null;
  search: string | null;
  deleted: boolean;
}
