import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";

const MESSAGES: Record<string, string> = {
  CONVERSATION_NOT_FOUND: "This conversation is no longer available.",
  CONVERSATION_CLOSED:
    "This conversation is closed: the other person can no longer read it.",
  CONVERSATION_NO_PORTAL_LOGIN:
    "Link a portal login first, so they can read your messages.",
  CONVERSATION_NO_AGENT: "You have no agent assigned yet.",
  CONVERSATION_RECORD_NOT_FOUND: "This contact no longer exists.",
  MESSAGE_NOT_FOUND: "This message no longer exists.",
  MESSAGE_DELETE_WINDOW_CLOSED:
    "Messages can be deleted for 15 minutes after sending.",
  PORTAL_LINK_NO_ACCOUNT:
    "No portal account with this email can be linked. Ask them to sign up with the same email first.",
  PORTAL_LINK_ALREADY_LINKED: "A portal login is already linked.",
  PORTAL_LINK_NOT_LINKED: "No portal login is linked.",
  COMMON_VALIDATION_FAILED: "Messages can be 1 to 2000 characters.",
};

export function describeMessagesError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
