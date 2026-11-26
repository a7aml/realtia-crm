import { ForbiddenException } from '@nestjs/common';
import { ClientStatus } from '../../generated/prisma/client.js';
import type { ErrorDetail } from '../../common/exceptions/error-response.interface.js';
import type { RecordScope } from '../access/record-scope.js';
import { canTransition } from './client-status.machine.js';
import { clientErrors } from './clients.errors.js';
import type { ContactKeys, PreferenceValues } from './clients.types.js';

type Range = [
  field: string,
  min: string | number | null,
  max: string | number | null,
  label: string,
];

/**
 * Access and data rules for clients (docs/business/clients.md). Reading is
 * scoped in the repositories; this file holds the write rules.
 */
export const clientsPolicy = {
  /** Only agents write, as themselves (admins get 403 from @Roles first). */
  writerAgentId(scope: RecordScope): string {
    if (scope.kind !== 'agent') throw new ForbiddenException();
    return scope.agentProfileId;
  },

  /** §2: at least one of email or phone, also after an edit. */
  assertHasContact(contact: ContactKeys): void {
    if (!contact.email && !contact.phone) throw clientErrors.contactRequired();
  },

  /** §4: the state machine; LOST needs a reason. */
  assertTransition(
    from: ClientStatus,
    to: ClientStatus,
    lostReason: string | null,
  ): void {
    if (!canTransition(from, to)) {
      throw clientErrors.invalidTransition(from, to);
    }
    if (to === ClientStatus.LOST && !lostReason?.trim()) {
      throw clientErrors.lostReasonRequired();
    }
  },

  /** §6 and decision: no viewings and no deals. */
  assertCanDelete(historyCount: number): void {
    if (historyCount > 0) throw clientErrors.hasHistory();
  },

  /** §5 and decision: min ≤ max for budget, bedrooms and size. */
  assertPreferenceRanges(values: PreferenceValues): void {
    const ranges: Range[] = [
      ['maxBudget', values.minBudget, values.maxBudget, 'budget'],
      ['maxBedrooms', values.minBedrooms, values.maxBedrooms, 'bedrooms'],
      ['maxSizeSqm', values.minSizeSqm, values.maxSizeSqm, 'size'],
    ];
    const problems: ErrorDetail[] = ranges
      .filter(
        ([, min, max]) =>
          min !== null && max !== null && Number(min) > Number(max),
      )
      .map(([field, , , label]) => ({
        field,
        message: `The highest ${label} must be at least the lowest.`,
      }));
    if (problems.length > 0) throw clientErrors.preferencesInvalid(problems);
  },
};
