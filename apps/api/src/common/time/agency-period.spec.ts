import {
  localDateAt,
  resolvePeriod,
  startOfLocalDay,
  startOfMonthsAgo,
  todayRange,
} from './agency-period.js';

const SG = 'Asia/Singapore';
// 2026-11-26 03:00 UTC = 11:00 in Singapore (UTC+8).
const NOW = new Date('2026-11-26T03:00:00.000Z');
const iso = (date: Date) => date.toISOString();

describe('agency periods (Asia/Singapore)', () => {
  it('starts a local day at 16:00 UTC the day before', () => {
    expect(iso(startOfLocalDay({ year: 2026, month: 11, day: 1 }, SG))).toBe(
      '2026-10-31T16:00:00.000Z',
    );
  });

  it('uses the local date, not the UTC date, near midnight', () => {
    // 2026-11-30 17:00 UTC is already 1 December in Singapore.
    expect(localDateAt(new Date('2026-11-30T17:00:00Z'), SG)).toEqual({
      year: 2026,
      month: 12,
      day: 1,
    });
  });

  it('resolves this month and compares with last month', () => {
    const period = resolvePeriod({ preset: 'this-month' }, NOW, SG);

    expect(iso(period.start)).toBe('2026-10-31T16:00:00.000Z');
    expect(iso(period.end)).toBe('2026-11-30T16:00:00.000Z');
    expect(iso(period.previous.start)).toBe('2026-09-30T16:00:00.000Z');
    expect(iso(period.previous.end)).toBe(iso(period.start));
  });

  it('resolves last month across a year boundary', () => {
    const january = new Date('2026-01-10T03:00:00Z');
    const period = resolvePeriod({ preset: 'last-month' }, january, SG);

    expect(iso(period.start)).toBe('2025-11-30T16:00:00.000Z'); // 1 Dec 2025
    expect(iso(period.previous.start)).toBe('2025-10-31T16:00:00.000Z'); // 1 Nov
  });

  it('resolves this quarter (Oct–Dec) and the previous one (Jul–Sep)', () => {
    const period = resolvePeriod({ preset: 'this-quarter' }, NOW, SG);

    expect(iso(period.start)).toBe('2026-09-30T16:00:00.000Z'); // 1 Oct
    expect(iso(period.end)).toBe('2026-12-31T16:00:00.000Z'); // 1 Jan 2027
    expect(iso(period.previous.start)).toBe('2026-06-30T16:00:00.000Z'); // 1 Jul
  });

  it('resolves this year and last year', () => {
    const period = resolvePeriod({ preset: 'this-year' }, NOW, SG);

    expect(iso(period.start)).toBe('2025-12-31T16:00:00.000Z');
    expect(iso(period.previous.start)).toBe('2024-12-31T16:00:00.000Z');
  });

  it('compares a custom range with the same number of days before it', () => {
    const period = resolvePeriod(
      { preset: 'custom', from: '2026-11-01', to: '2026-11-10' },
      NOW,
      SG,
    );

    expect(iso(period.start)).toBe('2026-10-31T16:00:00.000Z');
    expect(iso(period.end)).toBe('2026-11-10T16:00:00.000Z'); // after 10 Nov
    expect(iso(period.previous.start)).toBe('2026-10-21T16:00:00.000Z'); // 22 Oct
    expect(iso(period.previous.end)).toBe(iso(period.start));
  });

  it('rejects a custom range that ends before it starts', () => {
    expect(() =>
      resolvePeriod(
        { preset: 'custom', from: '2026-11-10', to: '2026-11-01' },
        NOW,
        SG,
      ),
    ).toThrow();
  });

  it('finds the start of the month 11 months ago (12-month trend)', () => {
    expect(iso(startOfMonthsAgo(11, NOW, SG))).toBe('2025-11-30T16:00:00.000Z'); // 1 Dec 2025
  });

  it('resolves this week from Monday and compares with last week', () => {
    // 26 Nov 2026 is a Thursday; the week starts Monday 23 Nov (local).
    const period = resolvePeriod({ preset: 'this-week' }, NOW, SG);
    expect(iso(period.start)).toBe('2026-11-22T16:00:00.000Z');
    expect(iso(period.end)).toBe('2026-11-29T16:00:00.000Z');
    expect(iso(period.previous.start)).toBe('2026-11-15T16:00:00.000Z');
    expect(iso(period.previous.end)).toBe('2026-11-22T16:00:00.000Z');
  });

  it('keeps a Sunday in the week that started the Monday before', () => {
    // Sunday 29 Nov 2026, 23:30 in Singapore.
    const sunday = new Date('2026-11-29T15:30:00Z');
    expect(iso(resolvePeriod({ preset: 'this-week' }, sunday, SG).start)).toBe(
      '2026-11-22T16:00:00.000Z',
    );
  });

  it('gives today as local midnight to midnight', () => {
    const today = todayRange(new Date('2026-11-30T17:00:00Z'), SG);
    expect(iso(today.start)).toBe('2026-11-30T16:00:00.000Z');
    expect(iso(today.end)).toBe('2026-12-01T16:00:00.000Z');
  });
});
