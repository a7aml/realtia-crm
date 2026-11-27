/**
 * The status color map (design rules §3). Every status badge takes its
 * color from here, so one status always looks the same everywhere.
 */
export type StatusTone = "success" | "info" | "warning" | "danger" | "neutral";

export const TONE_CLASSES: Record<StatusTone, string> = {
  success: "bg-status-success text-status-success-foreground",
  info: "bg-status-info text-status-info-foreground",
  warning: "bg-status-warning text-status-warning-foreground",
  danger: "bg-status-danger text-status-danger-foreground",
  neutral: "bg-status-neutral text-status-neutral-foreground",
};

/** Solid dot colors for small markers (e.g. pipeline stage headers). */
export const TONE_DOT_CLASSES: Record<StatusTone, string> = {
  success: "bg-status-success-foreground",
  info: "bg-status-info-foreground",
  warning: "bg-status-warning-foreground",
  danger: "bg-status-danger-foreground",
  neutral: "bg-status-neutral-foreground",
};

export type ViewingStatus =
  "REQUESTED" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

export const VIEWING_STATUS: Record<
  ViewingStatus,
  { label: string; tone: StatusTone }
> = {
  REQUESTED: { label: "Requested", tone: "warning" },
  CONFIRMED: { label: "Confirmed", tone: "success" },
  COMPLETED: { label: "Completed", tone: "neutral" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
  NO_SHOW: { label: "No-show", tone: "danger" },
};

export type DealStage =
  "NEW" | "VIEWING" | "OFFER" | "NEGOTIATION" | "CONTRACT" | "WON" | "LOST";

export const DEAL_STAGE: Record<
  DealStage,
  { label: string; tone: StatusTone }
> = {
  NEW: { label: "New", tone: "neutral" },
  VIEWING: { label: "Viewing", tone: "info" },
  OFFER: { label: "Offer", tone: "warning" },
  NEGOTIATION: { label: "Negotiation", tone: "warning" },
  CONTRACT: { label: "Contract", tone: "info" },
  WON: { label: "Won", tone: "success" },
  LOST: { label: "Lost", tone: "danger" },
};

export type AccountStatus = "ACTIVE" | "SUSPENDED";

export const ACCOUNT_STATUS: Record<
  AccountStatus,
  { label: string; tone: StatusTone }
> = {
  ACTIVE: { label: "Active", tone: "success" },
  SUSPENDED: { label: "Suspended", tone: "danger" },
};

export type CommissionStatus = "PENDING" | "APPROVED" | "PAID" | "CANCELLED";

export const COMMISSION_STATUS: Record<
  CommissionStatus,
  { label: string; tone: StatusTone }
> = {
  PENDING: { label: "Pending", tone: "warning" },
  APPROVED: { label: "Approved", tone: "info" },
  PAID: { label: "Paid", tone: "success" },
  CANCELLED: { label: "Cancelled", tone: "danger" },
};

export type PropertyStatus =
  | "DRAFT"
  | "AVAILABLE"
  | "RESERVED"
  | "UNDER_OFFER"
  | "SOLD"
  | "RENTED"
  | "WITHDRAWN";

export const PROPERTY_STATUS: Record<
  PropertyStatus,
  { label: string; tone: StatusTone }
> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  AVAILABLE: { label: "Available", tone: "success" },
  RESERVED: { label: "Reserved", tone: "info" },
  UNDER_OFFER: { label: "Under offer", tone: "warning" },
  SOLD: { label: "Sold", tone: "success" },
  RENTED: { label: "Rented", tone: "success" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
};

export type ClientStatus = "LEAD" | "ACTIVE" | "CLOSED" | "LOST";

export const CLIENT_STATUS: Record<
  ClientStatus,
  { label: string; tone: StatusTone }
> = {
  LEAD: { label: "Lead", tone: "info" },
  ACTIVE: { label: "Active", tone: "success" },
  CLOSED: { label: "Closed", tone: "neutral" },
  LOST: { label: "Lost", tone: "danger" },
};

export type OfferStatus =
  "PENDING" | "ACCEPTED" | "REJECTED" | "COUNTERED" | "WITHDRAWN" | "EXPIRED";

export const OFFER_STATUS: Record<
  OfferStatus,
  { label: string; tone: StatusTone }
> = {
  PENDING: { label: "Pending", tone: "warning" },
  ACCEPTED: { label: "Accepted", tone: "success" },
  REJECTED: { label: "Rejected", tone: "danger" },
  COUNTERED: { label: "Countered", tone: "info" },
  WITHDRAWN: { label: "Withdrawn", tone: "neutral" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};

export type ContractStatus =
  | "DRAFT"
  | "SENT"
  | "SIGNED"
  | "ACTIVE"
  | "COMPLETED"
  | "TERMINATED"
  | "EXPIRED";

export const CONTRACT_STATUS: Record<
  ContractStatus,
  { label: string; tone: StatusTone }
> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  SENT: { label: "Sent", tone: "info" },
  SIGNED: { label: "Signed", tone: "success" },
  ACTIVE: { label: "Active", tone: "success" },
  COMPLETED: { label: "Completed", tone: "neutral" },
  TERMINATED: { label: "Terminated", tone: "danger" },
  EXPIRED: { label: "Expired", tone: "neutral" },
};
