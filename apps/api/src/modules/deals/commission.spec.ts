import { commissionAmount, commissionRate } from './commission.js';

describe('commission', () => {
  it('is the final value times the rate, to the cent', () => {
    expect(commissionAmount('1250000.00', '2.00')).toBe('25000.00');
    expect(commissionAmount('3333333.33', '1.75')).toBe('58333.33');
    expect(commissionAmount('4500.00', '2.50')).toBe('112.50');
  });

  it('rounds half up, without float errors', () => {
    expect(commissionAmount('0.25', '2.00')).toBe('0.01');
    expect(commissionAmount('1000000.10', '0.10')).toBe('1000.00');
    expect(commissionAmount('999999999999.99', '100.00')).toBe(
      '999999999999.99',
    );
  });

  it("uses the agent's rate, else the agency default", () => {
    expect(commissionRate('1.50', '2')).toBe('1.50');
    expect(commissionRate(null, '2')).toBe('2.00');
  });
});
