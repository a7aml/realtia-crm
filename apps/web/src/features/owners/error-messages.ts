import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";
import type { OwnerFormValues } from "./schemas/owner-schema";

const MESSAGES: Record<string, string> = {
  OWNER_NOT_FOUND: "This owner no longer exists.",
  OWNER_DUPLICATE:
    "An owner with this email or phone already exists. Contact your admin.",
  OWNER_CONTACT_REQUIRED: "Enter an email or a phone number.",
  OWNER_HAS_PROPERTIES:
    "This owner still has properties, so they can't be deleted.",
};

/** Error codes that belong to one form field. */
export const FIELD_FOR_CODE: Record<string, keyof OwnerFormValues> = {
  OWNER_CONTACT_REQUIRED: "email",
};

export function describeOwnerError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
