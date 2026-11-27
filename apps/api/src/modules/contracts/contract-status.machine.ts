import {
  ContractStatus,
  ContractType,
  ListingType,
} from '../../generated/prisma/client.js';

const { DRAFT, SENT, SIGNED, ACTIVE, COMPLETED, TERMINATED, EXPIRED } =
  ContractStatus;

type Mover = 'agent' | 'system';
type Flow = Readonly<
  Partial<Record<ContractStatus, readonly [ContractStatus, Mover][]>>
>;

/**
 * Every allowed contract status change (contracts.md §3), in one place:
 *   SALE:   DRAFT → SENT → SIGNED → COMPLETED
 *   RENTAL: DRAFT → SENT → SIGNED → ACTIVE → COMPLETED / TERMINATED / EXPIRED
 * The queue job makes the date-driven moves (SIGNED → ACTIVE on the start
 * date, ACTIVE → EXPIRED after the end date); the agent makes the rest.
 * TERMINATED is allowed from SIGNED or ACTIVE (decision 2026-11-27).
 */
const FLOWS: Record<ContractType, Flow> = {
  [ContractType.SALE]: {
    [DRAFT]: [[SENT, 'agent']],
    [SENT]: [[SIGNED, 'agent']],
    [SIGNED]: [[COMPLETED, 'agent']],
  },
  [ContractType.RENTAL]: {
    [DRAFT]: [[SENT, 'agent']],
    [SENT]: [[SIGNED, 'agent']],
    [SIGNED]: [
      [ACTIVE, 'system'],
      [TERMINATED, 'agent'],
    ],
    [ACTIVE]: [
      [COMPLETED, 'agent'],
      [TERMINATED, 'agent'],
      [EXPIRED, 'system'],
    ],
  },
};

/** The contract type that matches a deal (contracts.md §2). */
export const CONTRACT_TYPE_FOR: Record<ListingType, ContractType> = {
  [ListingType.SALE]: ContractType.SALE,
  [ListingType.RENT]: ContractType.RENTAL,
};

export function canMove(
  type: ContractType,
  from: ContractStatus,
  to: ContractStatus,
  by: Mover,
): boolean {
  return (FLOWS[type][from] ?? []).some(
    ([target, mover]) => target === to && mover === by,
  );
}

/** The moves the agent may make now. */
export function agentMoves(
  type: ContractType,
  from: ContractStatus,
): ContractStatus[] {
  return (FLOWS[type][from] ?? [])
    .filter(([, mover]) => mover === 'agent')
    .map(([target]) => target);
}

/** Only drafts are edited or deleted; after SENT, never deleted (§3). */
export function isDraft(status: ContractStatus): boolean {
  return status === DRAFT;
}

/** The signed PDF can be (re)placed until the contract is signed. */
export function takesDocument(status: ContractStatus): boolean {
  return status === DRAFT || status === SENT;
}
