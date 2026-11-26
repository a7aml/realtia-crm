import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  CLIENT_NOT_FOUND: "This client no longer exists.",
  CLIENT_DUPLICATE:
    "A client with this email or phone already exists. Contact your admin.",
  CLIENT_CONTACT_REQUIRED: "Enter an email or a phone number.",
  CLIENT_INVALID_STATUS_TRANSITION:
    "The client can't move to that status from where they are now.",
  CLIENT_LOST_REASON_REQUIRED: "Say why the client was lost.",
  CLIENT_HAS_HISTORY:
    "This client has viewings or deals, so they can't be deleted. Mark them as lost instead.",
  CLIENT_LEAD_SOURCE_INVALID: "Choose one of the offered lead sources.",
  CLIENT_PREFERENCES_INVALID: "Some ranges are upside down.",
};

export function describeClientError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}

/** Field errors sent by the API (`details`), keyed by field name. */
export function fieldErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError)) return {};
  return Object.fromEntries(
    error.details.map((detail) => [detail.field, detail.message]),
  );
}
