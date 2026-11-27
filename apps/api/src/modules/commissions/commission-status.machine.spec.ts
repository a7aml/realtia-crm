import { CommissionStatus } from '../../generated/prisma/client.js';
import {
  canTransition,
  isAdjustable,
  nextStatuses,
} from './commission-status.machine.js';

const { PENDING, APPROVED, PAID, CANCELLED } = CommissionStatus;
const ALL = Object.values(CommissionStatus);
const ALLOWED: Record<CommissionStatus, CommissionStatus[]> = {
  [PENDING]: [APPROVED, CANCELLED],
  [APPROVED]: [PAID, CANCELLED],
  [PAID]: [],
  [CANCELLED]: [],
};

describe('commission status machine', () => {
  it.each(ALL.flatMap((from) => ALL.map((to) => [from, to] as const)))(
    '%s → %s',
    (from, to) => {
      expect(canTransition(from, to)).toBe(ALLOWED[from].includes(to));
    },
  );

  it('makes PAID and CANCELLED final', () => {
    expect(nextStatuses(PAID)).toEqual([]);
    expect(nextStatuses(CANCELLED)).toEqual([]);
  });

  it('adjusts only pending or approved commissions', () => {
    expect(ALL.filter(isAdjustable)).toEqual([PENDING, APPROVED]);
  });
});
