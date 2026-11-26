import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  VIEWING_NOT_FOUND: "This viewing no longer exists.",
  VIEWING_CLIENT_INVALID: "Choose one of your clients.",
  VIEWING_PROPERTY_UNAVAILABLE:
    "This listing is not open for viewings any more.",
  VIEWING_IN_PAST: "Choose a time in the future.",
  VIEWING_TIME_CONFLICT:
    "You or this listing already have a viewing at that time.",
  VIEWING_INVALID_STATUS_TRANSITION:
    "The viewing can't move to that status from where it is now.",
  VIEWING_NOT_STARTED:
    "This can only be recorded once the viewing has started.",
  VIEWING_CANCEL_REASON_REQUIRED: "Say why the viewing is cancelled.",
  VIEWING_NOT_RESCHEDULABLE:
    "Only requested or confirmed viewings can be rescheduled.",
  VIEWING_FEEDBACK_NOT_ALLOWED:
    "Feedback can be added once the viewing is completed.",
};

export function describeViewingError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
