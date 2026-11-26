import { UserStatus } from '../../generated/prisma/client.js';
import { agentErrors } from './agents.errors.js';
import type { AgentRecord } from './agents.types.js';

/**
 * Access and state rules for managing agents (docs/business/admin.md §3).
 * Only agent accounts are ever loaded as targets, so an admin can never
 * suspend, edit or delete themselves or another admin through these rules.
 */
export const agentsPolicy = {
  assertCanSuspend(agent: AgentRecord): void {
    if (agent.status === UserStatus.SUSPENDED) {
      throw agentErrors.alreadySuspended();
    }
  },

  assertCanReactivate(agent: AgentRecord): void {
    if (agent.status === UserStatus.ACTIVE) {
      throw agentErrors.alreadyActive();
    }
  },

  /** Delete only an agent who never signed in and has no related records. */
  assertCanDelete(agent: AgentRecord, hasRelatedRecords: boolean): void {
    if (agent.lastLoginAt !== null || hasRelatedRecords) {
      throw agentErrors.hasHistory();
    }
  },
};
