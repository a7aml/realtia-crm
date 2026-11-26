/**
 * Shared formatters (design rules §8): one way to show money, numbers, dates
 * and times everywhere. Dates use the viewer's time zone.
 */
const LOCALE = "en-SG";
const SQFT_PER_SQM = 10.7639;

/** Money arrives as a decimal string (never a float); converted only to display. */
export interface Money {
  amount: string;
  currency: string;
}

// Intl writes SGD as a bare "$" in en-SG; listings use "S$" to be clear.
const CURRENCY_PREFIX: Record<string, string> = { SGD: "S$" };

const amountFormatters = {
  standard: new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }),
  compact: new Intl.NumberFormat(LOCALE, {
    notation: "compact",
    maximumFractionDigits: 2,
  }),
};

/** "S$14,850,000", or "S$14.85M" when compact. */
export function formatMoney(
  money: Money,
  options: { compact?: boolean } = {},
): string {
  const amount = Number(money.amount);
  const prefix = CURRENCY_PREFIX[money.currency];
  if (!prefix) {
    return new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: money.currency,
      maximumFractionDigits: 0,
      notation: options.compact ? "compact" : "standard",
    }).format(amount);
  }
  const formatter = options.compact
    ? amountFormatters.compact
    : amountFormatters.standard;
  return `${prefix}${formatter.format(amount)}`;
}

const countFormatter = new Intl.NumberFormat(LOCALE);

export function formatCount(value: number): string {
  return countFormatter.format(value);
}

/** Areas are stored in m²; Singapore listings are read in square feet. */
export function formatAreaSqft(sizeSqm: number): string {
  return `${countFormatter.format(Math.round(sizeSqm * SQFT_PER_SQM))} sqft`;
}

const timeFormatter = new Intl.DateTimeFormat(LOCALE, {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "10:30 AM" */
export function formatTime(iso: string): string {
  return timeFormatter.format(new Date(iso));
}

const dayFormatter = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  day: "numeric",
  month: "short",
});

/** "Thursday 24 Oct" */
export function formatDayLong(date: Date): string {
  return dayFormatter.format(date);
}

const shortDateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
});

/** "Today, 10:30 AM", "Yesterday, 5:20 PM" or "22 Oct". */
export function formatRelativeDateTime(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const days = Math.floor(
    (startOfDay(now).getTime() - startOfDay(date).getTime()) / 86_400_000,
  );
  if (days === 0) return `Today, ${formatTime(iso)}`;
  if (days === 1) return `Yesterday, ${formatTime(iso)}`;
  return shortDateFormatter.format(date);
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function formatPercent(value: number): string {
  return `${Math.round(value)}%`;
}

const dateFormatter = new Intl.DateTimeFormat(LOCALE, {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/** "26 Nov 2026": the one date format for tables and details. */
export function formatDate(iso: string): string {
  return dateFormatter.format(new Date(iso));
}

/** A rate stored as a decimal string ("2.50") → "2.5%". */
export function formatRate(rate: string): string {
  return `${Number(rate)}%`;
}

/** "Today, 10:30 AM", "Yesterday, 5:20 PM", else "22 Oct 2026" (for logs). */
export function formatLogTime(iso: string, now = new Date()): string {
  const days = Math.floor(
    (startOfDay(now).getTime() - startOfDay(new Date(iso)).getTime()) /
      86_400_000,
  );
  return days <= 1 ? formatRelativeDateTime(iso, now) : formatDate(iso);
}

// Singapore numbers are stored as +65 and 8 digits; shown as "+65 9123 4567".
const SG_PHONE = /^\+65(\d{4})(\d{4})$/;

/** A stored E.164 phone in a readable form; other countries as stored. */
export function formatPhone(e164: string): string {
  const match = SG_PHONE.exec(e164);
  return match ? `+65 ${match[1]} ${match[2]}` : e164;
}
