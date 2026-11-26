import { ListingType, PropertyStatus } from '../../generated/prisma/client.js';
import {
  agentTransitions,
  canTransition,
  isClosed,
} from './property-status.machine.js';

const S = PropertyStatus;
const { SALE, RENT } = ListingType;

describe('property status machine', () => {
  it.each([
    [S.DRAFT, S.AVAILABLE],
    [S.AVAILABLE, S.RESERVED],
    [S.RESERVED, S.UNDER_OFFER],
    [S.AVAILABLE, S.WITHDRAWN],
    [S.RESERVED, S.WITHDRAWN],
    [S.UNDER_OFFER, S.WITHDRAWN],
    [S.WITHDRAWN, S.DRAFT],
  ])('allows %s → %s', (from, to) => {
    expect(canTransition(from, to, SALE)).toBe(true);
  });

  it.each([
    [S.DRAFT, S.RESERVED],
    [S.DRAFT, S.WITHDRAWN],
    [S.AVAILABLE, S.DRAFT],
    [S.RESERVED, S.AVAILABLE],
    [S.UNDER_OFFER, S.AVAILABLE],
    [S.UNDER_OFFER, S.RESERVED],
    [S.WITHDRAWN, S.AVAILABLE],
    [S.SOLD, S.WITHDRAWN],
    [S.RENTED, S.DRAFT],
    [S.AVAILABLE, S.AVAILABLE],
  ])('refuses %s → %s', (from, to) => {
    expect(canTransition(from, to, SALE)).toBe(false);
  });

  it('closes a sale as SOLD and a rental as RENTED only', () => {
    expect(canTransition(S.UNDER_OFFER, S.SOLD, SALE)).toBe(true);
    expect(canTransition(S.UNDER_OFFER, S.RENTED, SALE)).toBe(false);
    expect(canTransition(S.UNDER_OFFER, S.RENTED, RENT)).toBe(true);
    expect(canTransition(S.UNDER_OFFER, S.SOLD, RENT)).toBe(false);
  });

  it('never offers SOLD or RENTED to an agent', () => {
    expect(agentTransitions(S.UNDER_OFFER, SALE)).toEqual([S.WITHDRAWN]);
    expect(agentTransitions(S.UNDER_OFFER, RENT)).toEqual([S.WITHDRAWN]);
  });

  it('lists the moves an agent may make', () => {
    expect(agentTransitions(S.DRAFT, SALE)).toEqual([S.AVAILABLE]);
    expect(agentTransitions(S.AVAILABLE, RENT)).toEqual([
      S.RESERVED,
      S.WITHDRAWN,
    ]);
    expect(agentTransitions(S.WITHDRAWN, SALE)).toEqual([S.DRAFT]);
    expect(agentTransitions(S.SOLD, SALE)).toEqual([]);
  });

  it('treats SOLD and RENTED as closed', () => {
    expect(isClosed(S.SOLD)).toBe(true);
    expect(isClosed(S.RENTED)).toBe(true);
    expect(isClosed(S.UNDER_OFFER)).toBe(false);
  });
});
