import { ViewingStatus } from '../../generated/prisma/client.js';
import {
  canTransition,
  isActive,
  nextStatuses,
} from './viewing-status.machine.js';

const S = ViewingStatus;

describe('viewing status machine', () => {
  it.each([
    [S.REQUESTED, S.CONFIRMED],
    [S.CONFIRMED, S.COMPLETED],
    [S.REQUESTED, S.CANCELLED],
    [S.CONFIRMED, S.CANCELLED],
    [S.REQUESTED, S.NO_SHOW],
    [S.CONFIRMED, S.NO_SHOW],
  ])('allows %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    [S.REQUESTED, S.COMPLETED],
    [S.CONFIRMED, S.REQUESTED],
    [S.COMPLETED, S.CANCELLED],
    [S.CANCELLED, S.CONFIRMED],
    [S.NO_SHOW, S.COMPLETED],
  ])('refuses %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });

  it('offers completed and no-show only once the viewing started', () => {
    expect(nextStatuses(S.CONFIRMED, false)).toEqual([S.CANCELLED]);
    expect(nextStatuses(S.CONFIRMED, true)).toEqual([
      S.COMPLETED,
      S.CANCELLED,
      S.NO_SHOW,
    ]);
    expect(nextStatuses(S.REQUESTED, false)).toEqual([
      S.CONFIRMED,
      S.CANCELLED,
    ]);
  });

  it('holds the time slot while requested or confirmed', () => {
    expect([S.REQUESTED, S.CONFIRMED].every(isActive)).toBe(true);
    expect([S.COMPLETED, S.CANCELLED, S.NO_SHOW].some(isActive)).toBe(false);
  });
});
