import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  DOCUMENT_NOT_FOUND: "This document no longer exists.",
  DOCUMENT_RECORD_NOT_FOUND: "This record no longer exists.",
  DOCUMENT_FILE_MISSING: "Choose a file to upload.",
  DOCUMENT_LIMIT_REACHED:
    "This record already has 50 documents. Delete one first.",
  DOCUMENT_RESTORE_NOT_ALLOWED:
    "This document can't be restored: it was deleted more than 30 days ago, or its record was deleted.",
  STORAGE_FILE_TYPE_NOT_ALLOWED:
    "Only PDF, JPG, PNG and WebP files can be uploaded.",
  STORAGE_FILE_TOO_LARGE: "The file can be at most 10 MB.",
  STORAGE_UNAVAILABLE:
    "File storage isn't available right now. Try again in a moment.",
  AUTH_FORBIDDEN: "You can't change this document.",
};

export function describeDocumentError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
