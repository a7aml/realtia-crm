import {
  describeError,
  type ErrorDescription,
} from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";
import { MESSAGE_MAX_LENGTH } from "./types";

const MESSAGES: Record<string, string> = {
  ASSISTANT_CONVERSATION_NOT_FOUND:
    "This conversation is no longer available. Conversations are kept for 30 days.",
  ASSISTANT_TURN_IN_PROGRESS:
    "The assistant is still answering. Send again when it has finished.",
  ASSISTANT_ACTION_NOT_FOUND:
    "This change expired or was already handled. Ask the assistant again.",
  ASSISTANT_AUDIO_TOO_LARGE: "Recordings can be at most 60 seconds.",
  ASSISTANT_AUDIO_UNSUPPORTED:
    "This browser records in a format that is not supported. Type your message instead.",
  ASSISTANT_VOICE_UNAVAILABLE:
    "Voice input is unavailable right now. Type your message instead.",
  COMMON_TOO_MANY_REQUESTS:
    "You have sent a lot of messages. Wait a minute, then try again.",
  COMMON_VALIDATION_FAILED: `Messages can be 1 to ${MESSAGE_MAX_LENGTH} characters.`,
};

export function describeAssistantError(error: unknown): ErrorDescription {
  const message = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  return message ? { message } : describeError(error);
}
