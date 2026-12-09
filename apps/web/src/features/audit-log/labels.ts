import type { AuditEntry } from "./types";

/**
 * Readable names for every action the API records (audit-log.md §4). One
 * map; an action missing here is shown as its raw code.
 */
export const ACTION_LABELS: Record<string, string> = {
  "auth.signed_in": "Signed in",
  "auth.sign_in_failed": "Sign-in failed",
  "auth.locked": "Account locked after failed sign-ins",
  "auth.token_reuse": "Session token reused (all sessions ended)",
  "account.updated": "Profile updated",
  "account.avatar_changed": "Photo changed",
  "account.avatar_removed": "Photo removed",
  "account.password_changed": "Password changed",
  "account.sessions_revoked": "Signed out of sessions",
  "agent.created": "Agent created",
  "agent.updated": "Agent updated",
  "agent.suspended": "Agent suspended",
  "agent.reactivated": "Agent reactivated",
  "agent.password_reset": "Agent password reset",
  "agent.deleted": "Agent deleted",
  "client.created": "Client created",
  "client.updated": "Client updated",
  "client.deleted": "Client deleted",
  "client.status_changed": "Client status changed",
  "client.preferences_saved": "Client preferences saved",
  "client.activated_by_viewing": "Client activated by a viewing",
  "client.closed_by_deal": "Client closed by a won deal",
  "client.reassigned": "Client reassigned",
  "owner.created": "Owner created",
  "owner.updated": "Owner updated",
  "owner.deleted": "Owner deleted",
  "owner.reassigned": "Owner reassigned",
  "property.created": "Listing created",
  "property.updated": "Listing updated",
  "property.deleted": "Listing deleted",
  "property.status_changed": "Listing status changed",
  "property.status_changed_by_deal": "Listing status changed by a deal",
  "property.photo_added": "Photo added",
  "property.photo_removed": "Photo removed",
  "property.photos_reordered": "Photos reordered",
  "property.cover_changed": "Cover photo changed",
  "viewing.created": "Viewing booked",
  "viewing.rescheduled": "Viewing rescheduled",
  "viewing.status_changed": "Viewing status changed",
  "viewing.feedback_saved": "Viewing feedback saved",
  "deal.created": "Deal created",
  "deal.updated": "Deal updated",
  "deal.moved_forward": "Deal moved forward",
  "deal.moved_back": "Deal moved back",
  "deal.won": "Deal won",
  "deal.lost": "Deal lost",
  "deal.lost_property_unavailable": "Deal lost (listing no longer available)",
  "deal.reopened": "Deal reopened",
  "offer.created": "Offer made",
  "offer.countered": "Offer countered",
  "offer.accepted": "Offer accepted",
  "offer.rejected": "Offer rejected",
  "offer.withdrawn": "Offer withdrawn",
  "offer.expired": "Offer expired",
  "contract.created": "Contract created",
  "contract.updated": "Contract updated",
  "contract.deleted": "Contract deleted",
  "contract.status_changed": "Contract status changed",
  "contract.activated": "Contract activated",
  "contract.expired": "Contract expired",
  "contract.document_uploaded": "Signed PDF uploaded",
  "contract.document_link_issued": "Signed PDF downloaded",
  "contract.end_reminder": "Contract end reminder",
  "activity.created": "Activity logged",
  "activity.updated": "Activity edited",
  "activity.deleted": "Activity deleted",
  "task.created": "Task added",
  "task.updated": "Task edited",
  "task.status_changed": "Task status changed",
  "task.deleted": "Task deleted",
  "document.uploaded": "Document uploaded",
  "document.updated": "Document renamed or retyped",
  "document.deleted": "Document deleted",
  "document.restored": "Document restored",
  "document.downloaded": "Sensitive document downloaded",
  "commission.created": "Commission created",
  "commission.approved": "Commission approved",
  "commission.paid": "Commission paid",
  "commission.adjusted": "Commission adjusted",
  "commission.cancelled": "Commission cancelled",
  "lead_source.created": "Lead source created",
  "lead_source.renamed": "Lead source renamed",
  "lead_source.reordered": "Lead sources reordered",
  "lead_source.deleted": "Lead source deleted",
  "reassignment.completed": "Work reassigned",
  "notification.reassignment": "Reassignment notice",
  "export.requested": "CSV export requested",
  "privacy.requested": "Personal data request received",
  "privacy.export_ready": "Copy of personal data ready",
  "privacy.erased": "Personal data erased",
  "privacy.refused": "Erasure request refused",
  "privacy.cancelled": "Erasure request cancelled",
  "settings.updated": "Agency settings updated",
};

export const actionLabel = (code: string) => ACTION_LABELS[code] ?? code;

export const ENTITY_LABELS: Record<string, string> = {
  Client: "Client",
  Owner: "Owner",
  Property: "Listing",
  Deal: "Deal",
  Offer: "Offer",
  Contract: "Contract",
  Commission: "Commission",
  Viewing: "Viewing",
  User: "User",
  LeadSource: "Lead source",
  Document: "Document",
  Task: "Task",
  Activity: "Activity",
  Reassignment: "Reassignment",
  AgencySettings: "Agency settings",
  PrivacyRequest: "Data request",
  export: "Export",
};

export const entityLabel = (type: string) => ENTITY_LABELS[type] ?? type;

/** The admin page that shows a record, when there is one and it still exists. */
export function recordHref(entry: AuditEntry): string | null {
  const record = entry.record;
  if (!record?.exists || !entry.entityId) return null;
  switch (entry.entityType) {
    case "Client":
      return `/admin/clients/${entry.entityId}`;
    case "Owner":
      return `/admin/owners/${entry.entityId}`;
    case "Property":
      return `/admin/properties/${entry.entityId}`;
    case "PrivacyRequest":
      return `/admin/privacy-requests/${entry.entityId}`;
    default:
      // Offers, contracts, commissions and viewings live on their deal page.
      return record.dealId ? `/admin/deals/${record.dealId}` : null;
  }
}
