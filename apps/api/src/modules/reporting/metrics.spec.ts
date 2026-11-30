import {
  averageValue,
  daysBetween,
  leadConversion,
  needsAttention,
  noShowRate,
  stuckBefore,
  viewingConversion,
  winRate,
} from './metrics.js';

describe('report metrics', () => {
  it('win rate = won ÷ (won + lost)', () => {
    expect(winRate(3, 1)).toBe(0.75);
    expect(winRate(1, 2)).toBe(0.3333);
    expect(winRate(0, 0)).toBeNull();
    expect(winRate(0, 4)).toBe(0);
  });

  it('lead conversion = won deals ÷ new clients, may exceed 1', () => {
    expect(leadConversion(1, 4)).toBe(0.25);
    expect(leadConversion(3, 2)).toBe(1.5);
    expect(leadConversion(2, 0)).toBeNull();
  });

  it('viewing conversion = pairs with a deal ÷ viewed pairs', () => {
    expect(viewingConversion(2, 8)).toBe(0.25);
    expect(viewingConversion(0, 0)).toBeNull();
  });

  it('no-show rate = no-shows ÷ (completed + no-shows)', () => {
    expect(noShowRate(1, 9)).toBe(0.1);
    expect(noShowRate(0, 0)).toBeNull();
    expect(noShowRate(2, 0)).toBe(1);
  });

  it('average deal value', () => {
    expect(averageValue('3000000.00', 3)).toBe('1000000.00');
    expect(averageValue('0', 0)).toBeNull();
  });

  it('stuck = no stage change for the threshold, in whole days', () => {
    const now = new Date('2026-11-28T10:00:00Z');
    const before = stuckBefore(now, 14);
    expect(before.toISOString()).toBe('2026-11-14T10:00:00.000Z');
    expect(daysBetween(new Date('2026-11-14T10:00:00Z'), now)).toBe(14);
    expect(daysBetween(new Date('2026-11-14T10:00:01Z'), now)).toBe(13);
  });

  it('flags listings with ≥ 5 viewings and no offer', () => {
    expect(needsAttention(5, 0)).toBe(true);
    expect(needsAttention(4, 0)).toBe(false);
    expect(needsAttention(9, 1)).toBe(false);
  });
});
