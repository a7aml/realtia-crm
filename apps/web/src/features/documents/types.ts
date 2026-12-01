export type DocumentType =
  "IDENTITY" | "CONTRACT" | "FLOOR_PLAN" | "TITLE_DEED" | "FINANCIAL" | "OTHER";

export type RecordType = "CLIENT" | "OWNER" | "PROPERTY" | "DEAL";

export type DocumentsMode = "agent" | "admin";

export interface DocumentPerson {
  id: string;
  name: string;
}

export interface RecordDocument {
  id: string;
  type: DocumentType;
  fileName: string;
  format: "pdf" | "jpg" | "png" | "webp";
  sizeBytes: number;
  sensitive: boolean;
  contractFile: boolean;
  createdAt: string;
  deletedAt: string | null;
  uploadedBy: DocumentPerson;
  record: { type: RecordType; id: string; label: string } | null;
  agent: DocumentPerson | null;
  canEdit: boolean;
  canRestore: boolean;
}

export interface DocumentPage {
  items: RecordDocument[];
  page: number;
  pageSize: number;
  total: number;
  /** On one record's page: whether the user may upload to it. */
  canUpload: boolean | null;
}

export interface DocumentListQuery {
  page: number;
  pageSize: number;
  record?: { type: RecordType; id: string };
  search?: string;
  type?: DocumentType | "ALL";
  recordType?: RecordType | "ALL";
  agentId?: string;
  uploadedById?: string;
  from?: string;
  to?: string;
  deleted?: boolean;
}

/** documents.md §1, in the order people pick them. */
export const DOCUMENT_TYPE_LABELS: Record<DocumentType, string> = {
  IDENTITY: "Identity",
  CONTRACT: "Contract",
  FLOOR_PLAN: "Floor plan",
  TITLE_DEED: "Title deed",
  FINANCIAL: "Financial",
  OTHER: "Other",
};

export const RECORD_TYPE_LABELS: Record<RecordType, string> = {
  CLIENT: "Client",
  OWNER: "Owner",
  PROPERTY: "Property",
  DEAL: "Deal",
};

/** documents.md §1: the same limits the API checks (it reads the bytes). */
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;
export const ACCEPTED_FILES =
  "application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp";
const ACCEPTED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const isAcceptedFile = (file: File) =>
  ACCEPTED_TYPES.has(file.type) || /\.(pdf|jpe?g|png|webp)$/i.test(file.name);

const RECORD_PATHS: Record<RecordType, string> = {
  CLIENT: "/clients",
  OWNER: "/owners",
  PROPERTY: "/properties",
  DEAL: "/deals",
};

export const recordHref = (
  mode: DocumentsMode,
  record: { type: RecordType; id: string },
) =>
  `${mode === "admin" ? "/admin" : ""}${RECORD_PATHS[record.type]}/${record.id}`;

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
