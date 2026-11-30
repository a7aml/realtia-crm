import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  REPORT_INVALID_PERIOD:
    "Choose a start and an end date, in order, at most three years apart.",
  EXPORT_RATE_LIMITED: "You can request 5 exports per hour. Try again later.",
  EXPORT_NOT_FOUND: "This export no longer exists.",
  EXPORT_NOT_READY: "This export is not ready yet.",
  EXPORT_EXPIRED: "This export has expired. Export the report again.",
};

/** Why an export failed, from the error code stored on it (reports.md §4). */
export const EXPORT_FAILURES: Record<string, string> = {
  EXPORT_TOO_LARGE: "More than 100,000 rows. Narrow the filters and try again.",
  EXPORT_FORBIDDEN: "You no longer have access to this report.",
  EXPORT_INVALID_FILTERS: "The filters are no longer valid.",
  EXPORT_FAILED: "Something went wrong. Try again.",
};

export function describeReportError(error: unknown): ErrorDescription {
  if (error instanceof ApiError) {
    const message = MESSAGES[error.code];
    if (message) return { message };
  }
  return describeError(error);
}
