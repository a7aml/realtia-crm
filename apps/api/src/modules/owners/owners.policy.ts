import { ForbiddenException } from '@nestjs/common';
import type { RecordScope } from '../access/record-scope.js';
import { ownerErrors } from './owners.errors.js';
import type { ContactKeys } from './owners.types.js';

/**
 * Access and data rules for owners (docs/business/owners.md). Reading is
 * scoped in the repository (RecordScope); this file holds the write rules.
 */
export const ownersPolicy = {
  /**
   * Only agents write, and always as themselves. Admin writes are already
   * refused by @Roles (403); this is the safety net behind it.
   */
  writerAgentId(scope: RecordScope): string {
    if (scope.kind !== 'agent') {
      throw new ForbiddenException();
    }
    return scope.agentProfileId;
  },

  /** §2: at least one of email or phone, also after an edit. */
  assertHasContact(contact: ContactKeys): void {
    if (!contact.email && !contact.phone) {
      throw ownerErrors.contactRequired();
    }
  },

  /** §4: soft-deleted properties do not count (decision 2026-11-26). */
  assertCanDelete(livePropertyCount: number): void {
    if (livePropertyCount > 0) {
      throw ownerErrors.hasProperties();
    }
  },
};
