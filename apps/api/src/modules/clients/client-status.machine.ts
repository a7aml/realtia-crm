import { ClientStatus } from '../../generated/prisma/client.js';

const { LEAD, ACTIVE, CLOSED, LOST } = ClientStatus;

/**
 * Every allowed status change (clients.md §4), in one place:
 *   LEAD → ACTIVE → CLOSED; LEAD/ACTIVE → LOST (reason); LOST → LEAD (reopen)
 * CLOSED → LOST is not allowed (decision 2026-11-26).
 */
const TRANSITIONS: Readonly<Record<ClientStatus, readonly ClientStatus[]>> = {
  [LEAD]: [ACTIVE, LOST],
  [ACTIVE]: [CLOSED, LOST],
  [CLOSED]: [],
  [LOST]: [LEAD],
};

export function canTransition(from: ClientStatus, to: ClientStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function nextStatuses(from: ClientStatus): ClientStatus[] {
  return [...TRANSITIONS[from]];
}
