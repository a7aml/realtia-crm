import {
  fillMonths,
  monthKeys,
  percentChange,
  pointsChange,
  winRate,
} from './admin-dashboard.calculations.js';

describe('dashboard calculations', () => {
  it('computes percent change on decimal strings without float drift', () => {
    expect(percentChange('1200000.00', '1000000.00')).toBe(20);
    expect(percentChange('0.30', '0.10')).toBe(200);
    expect(percentChange('750', '1000')).toBe(-25);
  });

  it('has no percent change when the previous period was zero', () => {
    expect(percentChange('500', '0')).toBeNull();
  });

  it('computes win rate as won / (won + lost)', () => {
    expect(winRate(3, 1)).toBe(0.75);
    expect(winRate(1, 2)).toBe(0.3333);
    expect(winRate(0, 0)).toBeNull();
  });

  it('expresses a win-rate change in percentage points', () => {
    expect(pointsChange(0.75, 0.5)).toBe(25);
    expect(pointsChange(0.5, null)).toBeNull();
  });

  it('lists 12 month keys across a year boundary', () => {
    const keys = monthKeys({ year: 2025, month: 12 }, 12);

    expect(keys[0]).toBe('2025-12');
    expect(keys[1]).toBe('2026-01');
    expect(keys[11]).toBe('2026-11');
  });

  it('fills months without wins with zero', () => {
    const filled = fillMonths(
      ['2026-01', '2026-02', '2026-03'],
      [{ month: '2026-02', value: '1500000.00', count: 1 }],
    );

    expect(filled).toEqual([
      { month: '2026-01', value: '0', count: 0 },
      { month: '2026-02', value: '1500000.00', count: 1 },
      { month: '2026-03', value: '0', count: 0 },
    ]);
  });
});
