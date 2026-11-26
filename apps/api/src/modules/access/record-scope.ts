/**
 * Which records a signed-in user may see (owners.md §1, shared by clients,
 * owners, properties and viewings). Repositories turn it into a WHERE
 * clause, so records outside it are never loaded (security rules §2).
 */
export type RecordScope =
  /** Admin: every record, read only. */
  | { kind: 'agency' }
  /** Agent: records assigned to this agent profile. */
  | { kind: 'agent'; agentProfileId: string };

/** The agent profile id when scoped to one agent, else null. */
export function scopedAgentId(scope: RecordScope): string | null {
  return scope.kind === 'agent' ? scope.agentProfileId : null;
}
