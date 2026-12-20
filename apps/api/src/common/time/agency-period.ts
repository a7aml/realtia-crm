/**
 * Reporting periods in the agency's time zone (docs/business/admin.md §4–5).
 * Boundaries are instants: `start` inclusive, `end` exclusive.
 */
export type PeriodPreset =
  | 'this-week'
  | 'this-month'
  | 'last-month'
  | 'this-quarter'
  | 'this-year'
  | 'custom';

export interface DateRange {
  start: Date;
  end: Date;
}

export interface ResolvedPeriod extends DateRange {
  previous: DateRange;
}

export interface PeriodRequest {
  preset: PeriodPreset;
  /** Custom range, inclusive local dates (YYYY-MM-DD). */
  from?: string;
  to?: string;
}

interface LocalDate {
  year: number;
  month: number; // 1–12
  day: number;
}

const DAY_MS = 86_400_000;

/** The calendar date at `instant` in `timeZone`. */
export function localDateAt(instant: Date, timeZone: string): LocalDate {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(instant);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  return { year: value('year'), month: value('month'), day: value('day') };
}

/** Minutes the zone is ahead of UTC at `instant`. */
export function offsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(instant);
  const value = (type: string) =>
    Number(parts.find((part) => part.type === type)?.value);
  const asUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
    value('second'),
  );
  return Math.round((asUtc - instant.getTime()) / 60_000);
}

/** The instant local midnight starts on a calendar date in `timeZone`. */
export function startOfLocalDay(date: LocalDate, timeZone: string): Date {
  // Month/day overflow (e.g. month 13) rolls over like Date.UTC does.
  const guess = Date.UTC(date.year, date.month - 1, date.day);
  const first = guess - offsetMinutes(new Date(guess), timeZone) * 60_000;
  // Second pass settles zones whose offset differs at the guessed instant.
  return new Date(guess - offsetMinutes(new Date(first), timeZone) * 60_000);
}

const monthStart = (year: number, month: number, timeZone: string) =>
  startOfLocalDay({ year, month, day: 1 }, timeZone);

function parseLocalDate(value: string | undefined): LocalDate {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value ?? '');
  if (!match) {
    throw new Error(`Invalid date "${value}"`);
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

type MonthPreset = Exclude<PeriodPreset, 'custom' | 'this-week'>;

/** Calendar presets: [start of period, start of next period] by month index. */
const PRESET_MONTHS: Record<
  MonthPreset,
  (today: LocalDate) => { first: number; length: number }
> = {
  'this-month': (today) => ({ first: today.month, length: 1 }),
  'last-month': (today) => ({ first: today.month - 1, length: 1 }),
  'this-quarter': (today) => ({
    first: Math.floor((today.month - 1) / 3) * 3 + 1,
    length: 3,
  }),
  'this-year': () => ({ first: 1, length: 12 }),
};

function calendarPeriod(
  preset: MonthPreset,
  now: Date,
  timeZone: string,
): ResolvedPeriod {
  const today = localDateAt(now, timeZone);
  const { first, length } = PRESET_MONTHS[preset](today);
  return {
    start: monthStart(today.year, first, timeZone),
    end: monthStart(today.year, first + length, timeZone),
    previous: {
      start: monthStart(today.year, first - length, timeZone),
      end: monthStart(today.year, first, timeZone),
    },
  };
}

function customPeriod(
  request: PeriodRequest,
  timeZone: string,
): ResolvedPeriod {
  const from = parseLocalDate(request.from);
  const to = parseLocalDate(request.to);
  const start = startOfLocalDay(from, timeZone);
  const end = startOfLocalDay({ ...to, day: to.day + 1 }, timeZone);
  if (end <= start) {
    throw new Error('The end date must not be before the start date');
  }
  const days = Math.round((end.getTime() - start.getTime()) / DAY_MS);
  return {
    start,
    end,
    previous: {
      start: startOfLocalDay({ ...from, day: from.day - days }, timeZone),
      end: start,
    },
  };
}

/** Monday to Monday in local time (docs/business/agent-dashboard.md §2). */
function weekPeriod(now: Date, timeZone: string): ResolvedPeriod {
  const today = localDateAt(now, timeZone);
  // 0 = Sunday … 6 = Saturday, for the local calendar date.
  const weekday = new Date(
    Date.UTC(today.year, today.month - 1, today.day),
  ).getUTCDay();
  const monday = { ...today, day: today.day - ((weekday + 6) % 7) };
  const at = (offsetDays: number) =>
    startOfLocalDay({ ...monday, day: monday.day + offsetDays }, timeZone);
  return {
    start: at(0),
    end: at(7),
    previous: { start: at(-7), end: at(0) },
  };
}

export function resolvePeriod(
  request: PeriodRequest,
  now: Date,
  timeZone: string,
): ResolvedPeriod {
  if (request.preset === 'custom') return customPeriod(request, timeZone);
  if (request.preset === 'this-week') return weekPeriod(now, timeZone);
  return calendarPeriod(request.preset, now, timeZone);
}

/** Today in local time: [midnight, next midnight). */
export function todayRange(now: Date, timeZone: string): DateRange {
  const today = localDateAt(now, timeZone);
  return {
    start: startOfLocalDay(today, timeZone),
    end: startOfLocalDay({ ...today, day: today.day + 1 }, timeZone),
  };
}

/** Start of the month `monthsAgo` months before the current one (local time). */
export function startOfMonthsAgo(
  monthsAgo: number,
  now: Date,
  timeZone: string,
): Date {
  const today = localDateAt(now, timeZone);
  return monthStart(today.year, today.month - monthsAgo, timeZone);
}
