import { fromLocalDateTime, toLocalDateTime } from './local-date-time.js';

describe('local date-times', () => {
  it('reads and writes Singapore wall-clock times', () => {
    const instant = fromLocalDateTime('2026-12-24T15:00', 'Asia/Singapore');
    expect(instant?.toISOString()).toBe('2026-12-24T07:00:00.000Z');
    expect(toLocalDateTime(instant!, 'Asia/Singapore')).toBe(
      '2026-12-24T15:00',
    );
  });

  it('crosses midnight in UTC', () => {
    expect(
      toLocalDateTime(new Date('2026-12-20T17:30:00Z'), 'Asia/Singapore'),
    ).toBe('2026-12-21T01:30');
  });

  it('follows daylight saving where a zone has it', () => {
    expect(
      fromLocalDateTime('2026-07-01T09:00', 'Europe/London')?.toISOString(),
    ).toBe('2026-07-01T08:00:00.000Z');
  });

  it.each(['2026-02-30T10:00', '2026-12-24T25:00', '2026-12-24 15:00', ''])(
    'refuses %j',
    (value) => {
      expect(fromLocalDateTime(value, 'Asia/Singapore')).toBeNull();
    },
  );
});
