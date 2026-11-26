import type { CalendarView } from "./types";

/**
 * Calendar date maths in the viewer's time zone (design rules §8). Times
 * come from the API in UTC; the browser shows them locally (Singapore for
 * the agency).
 */
const DAY_MS = 86_400_000;

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Weeks start on Monday. */
export function startOfWeek(date: Date): Date {
  const day = startOfDay(date);
  return addDays(day, -((day.getDay() + 6) % 7));
}

export function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

export function isSameDay(a: Date, b: Date): boolean {
  return startOfDay(a).getTime() === startOfDay(b).getTime();
}

/** The days the view shows: [first, end). Month shows whole weeks. */
export function visibleRange(
  view: CalendarView,
  focus: Date,
): {
  start: Date;
  end: Date;
} {
  if (view === "day") {
    const start = startOfDay(focus);
    return { start, end: addDays(start, 1) };
  }
  if (view === "week") {
    const start = startOfWeek(focus);
    return { start, end: addDays(start, 7) };
  }
  const first = startOfMonth(focus);
  const start = startOfWeek(first);
  const nextMonth = new Date(first.getFullYear(), first.getMonth() + 1, 1);
  const weeks = Math.ceil(
    (nextMonth.getTime() - start.getTime()) / (7 * DAY_MS),
  );
  return { start, end: addDays(start, weeks * 7) };
}

/** The focus date one step back or forward in this view. */
export function step(view: CalendarView, focus: Date, direction: 1 | -1): Date {
  if (view === "day") return addDays(focus, direction);
  if (view === "week" || view === "list") return addDays(focus, 7 * direction);
  return new Date(focus.getFullYear(), focus.getMonth() + direction, 1);
}

export function days(start: Date, end: Date): Date[] {
  const list: Date[] = [];
  for (let day = start; day < end; day = addDays(day, 1)) list.push(day);
  return list;
}

const LOCALE = "en-SG";
const monthTitle = new Intl.DateTimeFormat(LOCALE, {
  month: "long",
  year: "numeric",
});
const dayTitle = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});
const shortDay = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
});

/** "December 2026", "Tuesday, 1 December 2026" or "30 Nov – 6 Dec". */
export function rangeTitle(view: CalendarView, focus: Date): string {
  if (view === "month") return monthTitle.format(focus);
  if (view === "day") return dayTitle.format(focus);
  const { start, end } = visibleRange("week", focus);
  return `${shortDay.format(start)} – ${shortDay.format(addDays(end, -1))}`;
}

/** Local "YYYY-MM-DD" and "HH:MM" for date and time inputs. */
export function toInputParts(date: Date): { date: string; time: string } {
  const pad = (value: number) => String(value).padStart(2, "0");
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

/** Local date and time inputs → an ISO instant in UTC for the API. */
export function fromInputParts(date: string, time: string): string {
  return new Date(`${date}T${time}:00`).toISOString();
}
