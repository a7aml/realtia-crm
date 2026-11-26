import { ClientStatus } from '../../generated/prisma/client.js';
import { canTransition, nextStatuses } from './client-status.machine.js';

const S = ClientStatus;

describe('client status machine', () => {
  it.each([
    [S.LEAD, S.ACTIVE],
    [S.ACTIVE, S.CLOSED],
    [S.LEAD, S.LOST],
    [S.ACTIVE, S.LOST],
    [S.LOST, S.LEAD],
  ])('allows %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    [S.LEAD, S.CLOSED],
    [S.ACTIVE, S.LEAD],
    [S.CLOSED, S.LOST],
    [S.CLOSED, S.ACTIVE],
    [S.LOST, S.ACTIVE],
    [S.LEAD, S.LEAD],
  ])('refuses %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it('lists the next statuses', () => {
    expect(nextStatuses(S.LEAD)).toEqual([S.ACTIVE, S.LOST]);
    expect(nextStatuses(S.CLOSED)).toEqual([]);
  });
});
