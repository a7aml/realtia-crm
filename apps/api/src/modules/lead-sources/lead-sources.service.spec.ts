import { conversionRate } from './lead-sources.service.js';

describe('lead source conversion rate', () => {
  it('is won deals ÷ clients, to four decimals', () => {
    expect(conversionRate(1, 4)).toBe(0.25);
    expect(conversionRate(2, 3)).toBe(0.6667);
    expect(conversionRate(0, 5)).toBe(0);
  });

  it('is null without clients, and may exceed 1 (lead-sources.md decisions)', () => {
    expect(conversionRate(3, 0)).toBeNull();
    expect(conversionRate(3, 2)).toBe(1.5);
  });
});
