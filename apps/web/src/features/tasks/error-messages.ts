import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  TASK_NOT_FOUND: "This task no longer exists.",
  TASK_RECORD_NOT_FOUND: "That record no longer exists or isn't yours.",
  TASK_INVALID_STATUS_TRANSITION:
    "The task changed meanwhile. Reload and try again.",
  AUTH_FORBIDDEN: "You can't change this task.",
};

export function describeTaskError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
