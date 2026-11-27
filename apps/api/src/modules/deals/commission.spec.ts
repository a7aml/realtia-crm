import { ListingType } from '../../generated/prisma/client.js';
import { commissionAmount, commissionRateFor } from './commission.js';

const DEFAULTS = { sale: '2', rental: '100' };

describe('commission', () => {
  it('is the final value times the rate, to the cent', () => {
    expect(commissionAmount('1250000.00', '2.00')).toBe('25000.00');
    expect(commissionAmount('3333333.33', '1.75')).toBe('58333.33');
    expect(commissionAmount('4500.00', '100.00')).toBe('4500.00');
    expect(commissionAmount('4500.00', '50.00')).toBe('2250.00');
  });

  it('rounds half up, without float errors, and allows 0', () => {
    expect(commissionAmount('0.25', '2.00')).toBe('0.01');
    expect(commissionAmount('1000000.10', '0.10')).toBe('1000.00');
    expect(commissionAmount('999999999999.99', '100.00')).toBe(
      '999999999999.99',
    );
    expect(commissionAmount('1250000.00', '0.00')).toBe('0.00');
  });

  it('uses the sale rate for a sale and the rental rate for a rent deal', () => {
    const rates = { sale: '1.50', rental: '80.00' };
    expect(commissionRateFor(ListingType.SALE, rates, DEFAULTS)).toEqual({
      basis: 'SALE',
      rate: '1.50',
    });
    expect(commissionRateFor(ListingType.RENT, rates, DEFAULTS)).toEqual({
      basis: 'RENTAL',
      rate: '80.00',
    });
  });

  it('falls back to the agency default per type', () => {
    const none = { sale: null, rental: null };
    expect(commissionRateFor(ListingType.SALE, none, DEFAULTS).rate).toBe(
      '2.00',
    );
    expect(commissionRateFor(ListingType.RENT, none, DEFAULTS).rate).toBe(
      '100.00',
    );
    expect(
      commissionRateFor(ListingType.RENT, { sale: '3', rental: null }, DEFAULTS)
        .rate,
    ).toBe('100.00');
  });
});
