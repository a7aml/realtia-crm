/** Limits from ai-assistant.md §8. */
export const MAX_MESSAGE_LENGTH = 1_000;
export const MAX_TOOL_STEPS = 6;
export const MESSAGES_PER_MINUTE = 10;
export const MESSAGES_PER_DAY = 200;

/** Conversations and their messages are kept this long (§6). */
export const RETENTION_DAYS = 30;

/** The latest steps sent to the model; older ones are left out. */
export const HISTORY_LIMIT = 40;
export const TITLE_LENGTH = 120;

/** A turn holds its conversation this long at most (a crashed job frees it). */
export const TURN_LOCK_SECONDS = 120;

/** Shown when a turn cannot finish (§8). */
export const UNAVAILABLE_REPLY = 'Assistant unavailable, try again.';
export const STEP_LIMIT_REPLY =
  'I stopped here: that needed more steps than I may take at once. The steps above are what I did. Ask again for the rest.';

/** A confirm card's tool result (ai-assistant.md §4). */
export const AWAITING_CONFIRMATION = 'awaiting_confirmation';
