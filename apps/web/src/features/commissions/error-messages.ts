import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  COMMISSION_NOT_FOUND: "This commission no longer exists.",
  COMMISSION_NOT_ADJUSTABLE:
    "Only pending or approved commissions can be adjusted.",
  COMMISSION_PAID_AT_INVALID: "The payment date cannot be in the future.",
  COMMISSION_CANCEL_NOTE_REQUIRED: "Say why the commission is cancelled.",
  COMMISSION_INVALID_PERIOD: "Choose a start and an end date, in order.",
};

/**
 * A refused bulk action names how many could not move; nothing changed,
 * so the message says so (commissions.md decisions).
 */
export function describeCommissionError(error: unknown): ErrorDescription {
  if (error instanceof ApiError) {
    if (error.code === "COMMISSION_INVALID_STATUS_TRANSITION") {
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
