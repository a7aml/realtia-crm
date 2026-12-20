import type { PeriodPreset } from "@/features/admin-dashboard/types";

// Mirrors the API's audit log contract
// (apps/api/src/modules/audit-log/dto/audit-log.dto.ts).
export const AUDIT_ENTITY_TYPES = [
  "Client",
  "Owner",
  "Property",
  "Deal",
  "Offer",
  "Contract",
  "Commission",
  "Viewing",
  "User",
  "LeadSource",
  "Document",
  "Reassignment",
  "AgencySettings",
  "PrivacyRequest",
  "export",
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];

export type AuditPeriod = PeriodPreset | "all-time";

/** By the user, or via the AI assistant for them (ai-assistant.md §6). */
export const AUDIT_SOURCES = ["USER", "AI_ASSISTANT"] as const;
export type AuditSource = (typeof AUDIT_SOURCES)[number];

export interface AuditFilters {
  period: AuditPeriod;
  from: string;
  to: string;
  /** A user id, "system", or "all". */
  actorId: string;
  /** A record type, or "all". */
  entityType: string;
  /** An action code, or "all". */
  action: string;
  /** An AuditSource, or "all". */
  source: string;
  /** One record's history (from a History link), or "". */
  entityId: string;
  /** That record's name, for the "History of" line. */
  entityName: string;
}

export interface AuditEntry {
  id: string;
  createdAt: string;
  actor: { id: string; name: string; role: string } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  record: {
    name: string | null;
    exists: boolean;
    dealId: string | null;
  } | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ipAddress: string | null;
  requestId: string | null;
  source: AuditSource;
}

export interface AuditPage {
  items: AuditEntry[];
  nextCursor: string | null;
}

export interface AuditActor {
  id: string;
  name: string;
  role: string;
}
