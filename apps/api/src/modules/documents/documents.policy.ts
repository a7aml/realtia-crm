import type { DocumentType } from '../../generated/prisma/client.js';
import type { RecordScope } from '../access/record-scope.js';
import {
  type DocumentRow,
  type RecordRow,
  RESTORE_WINDOW_DAYS,
  SENSITIVE_TYPES,
} from './documents.types.js';

const DAY_MS = 86_400_000;

/** The signed-in user, as the rules need them. */
export interface Viewer {
  userId: string;
  scope: RecordScope;
}

type Readable = Pick<
  RecordRow,
  'agentProfileId' | 'sharedListing' | 'listingAgentId'
>;

type Visible = Pick<
  DocumentRow,
  | 'type'
  | 'contractFile'
  | 'recordType'
  | 'recordAgentProfileId'
  | 'sharedListing'
  | 'listingAgentId'
>;

const isAdmin = (viewer: Viewer) => viewer.scope.kind === 'agency';
const myProfile = (viewer: Viewer) =>
  viewer.scope.kind === 'agent' ? viewer.scope.agentProfileId : null;

/** Who may do what with documents (docs/business/documents.md §2). */
export const documentsPolicy = {
  isSensitive(type: DocumentType): boolean {
    return SENSITIVE_TYPES.includes(type);
  },

  /** An admin, or the agent the record belongs to. */
  ownsRecord(viewer: Viewer, agentProfileId: string | null): boolean {
    return isAdmin(viewer) || agentProfileId === myProfile(viewer);
  },

  /** Owned, a shared listing, or a deal on the viewer's listing. */
  readsRecord(viewer: Viewer, record: Readable): boolean {
    if (documentsPolicy.ownsRecord(viewer, record.agentProfileId)) return true;
    return (
      record.sharedListing ||
      (record.listingAgentId !== null &&
        record.listingAgentId === myProfile(viewer))
    );
  },

  /**
   * §2: everything on records the viewer owns. On records they only read,
   * never the sensitive types, nor the signed contract PDF (contracts.md §4).
   */
  canSee(viewer: Viewer, doc: Visible): boolean {
    if (documentsPolicy.ownsRecord(viewer, doc.recordAgentProfileId)) {
      return true;
    }
    if (doc.contractFile || documentsPolicy.isSensitive(doc.type)) return false;
    return documentsPolicy.readsRecord(viewer, {
      agentProfileId: doc.recordAgentProfileId,
      sharedListing: doc.recordType === 'PROPERTY' && doc.sharedListing,
      listingAgentId: doc.recordType === 'DEAL' ? doc.listingAgentId : null,
    });
  },

  /** §2: admins on any record, agents on the records they own. */
  canUpload(
    viewer: Viewer,
    record: Pick<RecordRow, 'agentProfileId'>,
  ): boolean {
    return documentsPolicy.ownsRecord(viewer, record.agentProfileId);
  },

  /**
   * Rename, change type and delete (§2): admins always; agents only their
   * own uploads, on records they own. Contract PDFs belong to Contracts.
   */
  canEdit(
    viewer: Viewer,
    doc: Pick<
      DocumentRow,
      'contractFile' | 'deletedAt' | 'recordAgentProfileId' | 'uploadedById'
    >,
  ): boolean {
    if (doc.contractFile || doc.deletedAt) return false;
    if (isAdmin(viewer)) return true;
    return (
      doc.recordAgentProfileId === myProfile(viewer) &&
      doc.uploadedById === viewer.userId
    );
  },

  /** Decisions: an admin restores within 30 days, while the record exists. */
  canRestore(
    viewer: Viewer,
    doc: Pick<
      DocumentRow,
      'contractFile' | 'deletedAt' | 'recordId' | 'recordDeleted'
    >,
    now: Date,
  ): boolean {
    return (
      isAdmin(viewer) &&
      !doc.contractFile &&
      doc.deletedAt !== null &&
      now.getTime() - doc.deletedAt.getTime() < RESTORE_WINDOW_DAYS * DAY_MS &&
      doc.recordId !== null &&
      !doc.recordDeleted
    );
  },

  /** §5: downloads of sensitive documents (and contract PDFs) are audited. */
  auditsDownload(doc: Pick<DocumentRow, 'type' | 'contractFile'>): boolean {
    return doc.contractFile || documentsPolicy.isSensitive(doc.type);
  },
};
