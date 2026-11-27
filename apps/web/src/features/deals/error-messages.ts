import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  DEAL_NOT_FOUND: "This deal no longer exists.",
  DEAL_CLIENT_INVALID: "Choose one of your clients who is a lead or active.",
  DEAL_PROPERTY_UNAVAILABLE:
    "This listing is not open for deals. Choose an available, reserved or under-offer listing.",
  DEAL_TYPE_MISMATCH:
    "The deal type must match the listing: sale for a sale listing, rent for a rental.",
  DEAL_ALREADY_EXISTS: "This client already has an open deal on this listing.",
  DEAL_CONFLICT:
    "Someone changed this deal a moment ago. It has been reloaded; try again.",
  DEAL_INVALID_STAGE_TRANSITION:
    "A deal moves one stage at a time, forward or back.",
  DEAL_NOTE_REQUIRED: "Add a note.",
  DEAL_CONTRACT_NOT_DRAFT:
    "The contract has been sent. Mark the deal as lost instead.",
  DEAL_NOT_REOPENABLE:
    "This deal can't be reopened: the listing is no longer available.",
  DEAL_CLOSED: "Won and lost deals can't be edited.",
};

/** DEAL_REQUIREMENT_NOT_MET carries the exact requirement in its message. */
export function describeDealError(error: unknown): ErrorDescription {
  if (error instanceof ApiError) {
    if (error.code === "DEAL_REQUIREMENT_NOT_MET") {
      return { message: error.message };
    }
    const message = MESSAGES[error.code];
    if (message) return { message };
  }
  return describeError(error);
}

export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(
    error.details.map((detail) => [detail.field, detail.message]),
  );
}
