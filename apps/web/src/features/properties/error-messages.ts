import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  PROPERTY_NOT_FOUND: "This listing no longer exists.",
  PROPERTY_OWNER_INVALID: "Choose one of your owners.",
  PROPERTY_READ_ONLY: "Sold and rented listings can no longer be changed.",
  PROPERTY_INVALID_STATUS_TRANSITION:
    "The listing can't move to that status from where it is now.",
  PROPERTY_NOT_PUBLISHABLE: "This listing is missing what it needs to go live.",
  PROPERTY_CANNOT_DELETE:
    "Only drafts without viewings can be deleted. Withdraw the listing instead.",
  PROPERTY_PHOTO_NOT_FOUND: "This photo no longer exists.",
  PROPERTY_PHOTO_LIMIT: "A listing can have at most 20 photos.",
  PROPERTY_PHOTO_REQUIRED:
    "A published listing needs at least one photo. Add another first.",
  PROPERTY_PHOTO_ORDER_INVALID:
    "The photos changed meanwhile. Reload the page and try again.",
  STORAGE_UPLOAD_NOT_FOUND: "The upload did not arrive. Try again.",
  STORAGE_FILE_TOO_LARGE: "Photos can be at most 10 MB.",
  STORAGE_FILE_TYPE_NOT_ALLOWED: "Only JPG, PNG and WebP photos are allowed.",
  STORAGE_UNAVAILABLE: "The photo service is not available. Try again soon.",
};

export function describePropertyError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}

/** "Missing: district, photos" from a PROPERTY_NOT_PUBLISHABLE error. */
export function publishProblems(error: unknown): string[] {
  if (!(error instanceof ApiError) || error.code !== "PROPERTY_NOT_PUBLISHABLE")
    return [];
  return error.details.map((detail) => detail.message);
}
