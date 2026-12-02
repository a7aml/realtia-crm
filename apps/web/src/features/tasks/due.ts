import { formatTime } from "@/lib/format";

const shortDate = new Intl.DateTimeFormat("en-SG", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

function dayOffset(date: Date, now: Date): number {
  const start = (value: Date) =>
    new Date(value.getFullYear(), value.getMonth(), value.getDate()).getTime();
  return Math.round((start(date) - start(now)) / 86_400_000);
}

/** "Today, 9:00 AM", "Tomorrow, 9:00 AM", "Yesterday, …" or "Fri 5 Dec, …". */
export function formatDue(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const offset = dayOffset(date, now);
  const day =
    offset === 0
      ? "Today"
      : offset === 1
        ? "Tomorrow"
        : offset === -1
          ? "Yesterday"
          : shortDate.format(date);
  return `${day}, ${formatTime(iso)}`;
}

/**
 * A quick-added task is due today (tasks.md §4): at 6 pm, or at the end of
 * the day once 6 pm has passed.
 */
export function dueLaterToday(now = new Date()): string {
  const due = new Date(now);
  due.setHours(18, 0, 0, 0);
  if (due.getTime() <= now.getTime()) due.setHours(23, 59, 0, 0);
  return due.toISOString();
}
