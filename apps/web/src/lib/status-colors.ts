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
