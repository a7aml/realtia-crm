import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  ACTIVITY_NOT_FOUND: "This activity no longer exists.",
  ACTIVITY_RECORD_NOT_FOUND: "This record no longer exists or isn't yours.",
  ACTIVITY_EDIT_WINDOW_CLOSED:
    "Activities can be changed for 24 hours after they're logged. Ask an admin to delete it.",
  ACTIVITY_IN_FUTURE:
    "Pick a time that has passed. To plan something, add a task.",
  ACTIVITY_BODY_REQUIRED: "Write the note.",
  ACTIVITY_REASON_REQUIRED: "Say why the activity is deleted.",
  AUTH_FORBIDDEN: "You can't change this activity.",
};

export function describeActivityError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
