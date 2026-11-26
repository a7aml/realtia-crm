import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";
import type { AgentFormValues } from "./schemas/agent-schema";

const MESSAGES: Record<string, string> = {
  AGENT_NOT_FOUND: "This agent no longer exists.",
  AGENT_EMAIL_TAKEN: "Another account already uses this email.",
  AGENT_LICENSE_TAKEN: "Another agent already has this license number.",
  AGENT_HAS_HISTORY:
    "This agent has signed in or has records, so they can't be deleted. Suspend them instead.",
  AGENT_ALREADY_SUSPENDED: "This agent is already suspended.",
  AGENT_ALREADY_ACTIVE: "This agent is already active.",
  AUTH_WEAK_PASSWORD:
    "This temporary password is too weak. Leave it empty to generate one.",
};

/** Error codes that belong to one form field. */
export const FIELD_FOR_CODE: Record<string, keyof AgentFormValues> = {
  AGENT_EMAIL_TAKEN: "email",
  AGENT_LICENSE_TAKEN: "licenseNumber",
  AUTH_WEAK_PASSWORD: "temporaryPassword",
};

export function describeAgentError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
