import type { Cell, TableColumn } from '../reports/report-tables.js';

/** Excel reads a UTF-8 file correctly only with a byte order mark (§4). */
export const UTF8_BOM = '﻿';
const LINE_END = '\r\n';

// Spreadsheets run a cell starting with one of these as a formula (§4).
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

/** Quotes a cell when it holds a comma, quote or line break. */
function quoted(text: string): string {
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Text a user typed: a leading single quote stops it being a formula. */
export function textCell(text: string): string {
  return quoted(FORMULA_START.test(text) ? `'${text}` : text);
}

// Building a formatter is slow; an export formats up to 100,000 dates.
const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    });
    formatters.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * An instant as ISO 8601 in agency time with its offset, for example
 * 2026-11-28T14:05:00+08:00 (§4: dates in Asia/Singapore time).
 */
export function isoInZone(instant: Date, timeZone: string): string {
  const parts: Record<string, string> = {};
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    parts[part.type] = part.value;
  }
  const name = parts.timeZoneName ?? 'GMT';
  const offset = name === 'GMT' ? '+00:00' : name.replace('GMT', '');
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}${offset}`;
}

/**
 * One cell. Money and rates are plain numbers (the currency has its own
 * column); a number is never escaped, so negatives stay numbers. Anything
 * else is treated as text.
 */
export function csvCell(
  value: Cell,
  column: TableColumn,
  timeZone: string,
): string {
  if (value === null) return '';
  if (value instanceof Date) return isoInZone(value, timeZone);
  if (typeof value === 'number') {
    return Number.isFinite(value) ? String(value) : '';
  }
  if (column.kind === 'money' && PLAIN_NUMBER.test(value)) return value;
  if (column.kind === 'date') {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return isoInZone(date, timeZone);
  }
  return textCell(value);
}

export function csvHeader(columns: TableColumn[]): string {
  return columns.map((column) => textCell(column.header)).join(',') + LINE_END;
}

export function csvRows(
  rows: Record<string, Cell>[],
  columns: TableColumn[],
  timeZone: string,
): string {
  return rows
    .map(
      (row) =>
        columns
          .map((column) => csvCell(row[column.key] ?? null, column, timeZone))
          .join(',') + LINE_END,
    )
    .join('');
}
