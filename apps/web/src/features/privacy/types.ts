import type { StatusTone } from "@/lib/status-colors";

// Mirrors the API's personal data request contract
// (apps/api/src/modules/privacy/dto/privacy.dto.ts), docs/business/pdpa.md.
export type PrivacyKind = "ACCESS" | "ERASURE";
export type PrivacyStatus =
  "PENDING" | "COMPLETED" | "REFUSED" | "CANCELLED" | "FAILED";
export type PrivacyRecordType = "CLIENT" | "OWNER";

export interface MyPrivacyRequest {
  id: string;
  kind: PrivacyKind;
  status: PrivacyStatus;
  refusalReason: string | null;
  downloadable: boolean;
  fileExpiresAt: string | null;
  createdAt: string;
  completedAt: string | null;
}

export interface PrivacyRequest extends MyPrivacyRequest {
  recordType: PrivacyRecordType;
  recordId: string;
  personName: string;
  requestedByName: string | null;
  handledByName: string | null;
  dueAt: string;
  overdue: boolean;
}

export interface PrivacyCount {
  item: string;
  count: number;
}

export interface PrivacyBlocker {
  kind: "DEAL" | "CONTRACT" | "PROPERTY";
  id: string;
  label: string;
}

export interface PrivacyRequestDetail extends PrivacyRequest {
  preview: {
    hasLogin: boolean;
    erased: PrivacyCount[];
    kept: PrivacyCount[];
    blockers: PrivacyBlocker[];
  } | null;
}

export interface PrivacyRequestPage {
  items: PrivacyRequest[];
  page: number;
  pageSize: number;
  total: number;
}

export interface PrivacyFilters {
  status: PrivacyStatus | "all";
  kind: PrivacyKind | "all";
  page: number;
}

export const KIND_LABELS: Record<PrivacyKind, string> = {
  ACCESS: "Copy of data",
  ERASURE: "Erasure",
};

export const STATUS_META: Record<
  PrivacyStatus,
  { label: string; tone: StatusTone }
> = {
  PENDING: { label: "Open", tone: "warning" },
  COMPLETED: { label: "Done", tone: "success" },
  REFUSED: { label: "Refused", tone: "danger" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  FAILED: { label: "Failed", tone: "danger" },
};

export const PRIVACY_BASE = "/admin/privacy-requests";

/** The admin page of the record a request is about. */
export const recordHref = (request: {
  recordType: PrivacyRecordType;
  recordId: string;
}) =>
  `/admin/${request.recordType === "CLIENT" ? "clients" : "owners"}/${request.recordId}`;
