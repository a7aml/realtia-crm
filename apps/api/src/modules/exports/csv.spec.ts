import type { TableColumn } from '../reports/report-tables.js';
import { csvCell, csvHeader, csvRows, isoInZone, textCell } from './csv.js';

const SGT = 'Asia/Singapore';
const text: TableColumn = { key: 'name', header: 'Name' };
const money: TableColumn = { key: 'value', header: 'Value', kind: 'money' };
const date: TableColumn = { key: 'at', header: 'At', kind: 'date' };

describe('CSV injection (reports.md §4)', () => {
  it.each(['=SUM(A1:A2)', '+1', '-1+2', '@cmd', '\tx', '\rx'])(
    'prefixes %j with a single quote',
    (value) => {
      expect(csvCell(value, text, SGT).replace(/^"/, '')).toMatch(/^'/);
    },
  );

  it('leaves ordinary text alone', () => {
    expect(textCell('Tan Ah Kow')).toBe('Tan Ah Kow');
  });

  it('quotes commas, quotes and line breaks', () => {
    expect(textCell('a,b')).toBe('"a,b"');
    expect(textCell('say "hi"')).toBe('"say ""hi"""');
    expect(textCell('two\nlines')).toBe('"two\nlines"');
  });

  it('quotes a formula that also needs quoting', () => {
    expect(textCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
  });

  it('keeps numbers and money as plain numbers, negatives included', () => {
    expect(csvCell(-12.5, text, SGT)).toBe('-12.5');
    expect(csvCell('-500.00', money, SGT)).toBe('-500.00');
    expect(csvCell('1250000.00', money, SGT)).toBe('1250000.00');
  });

  it('treats a non-numeric value in a money column as text', () => {
    expect(csvCell('=1+1', money, SGT)).toBe("'=1+1");
  });

  it('writes empty cells for null', () => {
    expect(csvCell(null, text, SGT)).toBe('');
  });
});

describe('dates', () => {
  it('writes ISO 8601 in Singapore time with the offset', () => {
    const instant = new Date('2026-11-28T06:05:09Z');
    expect(isoInZone(instant, SGT)).toBe('2026-11-28T14:05:09+08:00');
    expect(csvCell(instant, date, SGT)).toBe('2026-11-28T14:05:09+08:00');
  });

  it('crosses midnight into the next Singapore day', () => {
    expect(isoInZone(new Date('2026-11-28T16:30:00Z'), SGT)).toBe(
      '2026-11-29T00:30:00+08:00',
    );
  });

  it('writes UTC as +00:00', () => {
    expect(isoInZone(new Date('2026-01-01T00:00:00Z'), 'UTC')).toBe(
      '2026-01-01T00:00:00+00:00',
    );
  });
});

describe('rows', () => {
  it('writes a header and CRLF rows in column order', () => {
    const columns = [text, money];
    expect(csvHeader(columns)).toBe('Name,Value\r\n');
    expect(
      csvRows([{ value: '10.00', name: 'A, B', extra: 'x' }], columns, SGT),
    ).toBe('"A, B",10.00\r\n');
  });
});
