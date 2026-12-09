import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

// docs/errors.md, "Personal data requests".
const MESSAGES: Record<string, string> = {
  PRIVACY_NOT_LINKED:
    "Your account is not linked to your record yet. Contact the agency.",
  PRIVACY_REQUEST_NOT_FOUND: "This request no longer exists.",
  PRIVACY_RECORD_NOT_FOUND: "This person no longer exists or was erased.",
  PRIVACY_REQUEST_ALREADY_PENDING:
    "A request of this kind is already open. Wait for it to finish.",
  PRIVACY_REQUEST_NOT_PENDING:
    "This request was already handled. Reload the page.",
  PRIVACY_EMAIL_MISMATCH: "That is not your account email.",
  PRIVACY_NAME_MISMATCH: "Type the name exactly as shown.",
  PRIVACY_ERASURE_BLOCKED:
    "The data is still needed. Close what is listed first, or refuse the request.",
  PRIVACY_NOT_AN_ERASURE: "Only erasure requests can be approved or refused.",
  PRIVACY_FILE_NOT_READY: "The copy is not ready yet. Try again in a minute.",
  PRIVACY_FILE_EXPIRED: "This copy has expired. Ask for a new one.",
};

export function describePrivacyError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
