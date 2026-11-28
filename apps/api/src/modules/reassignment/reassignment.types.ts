/** Movable roots (reassignment.md §2): clients and owners. */
export type RootKind = 'client' | 'owner';

export interface Root {
  kind: RootKind;
  id: string;
  /** The agent profile the root belongs to now. */
  agentProfileId: string;
  name: string;
}

/** What a reassignment asks for (reassignment.md §3, two modes). */
export type ReassignTarget =
  | { mode: 'SELECTED'; clientIds: string[]; ownerIds: string[] }
  | { mode: 'ALL_FROM_AGENT'; fromAgentProfileId: string };

export interface TargetAgent {
  profileId: string;
  userId: string;
  firstName: string;
  lastName: string;
}

export interface MovedViewing {
  id: string;
  clientId: string;
  agentProfileId: string;
  scheduledAt: Date;
  durationMinutes: number;
  propertyTitle: string;
}

/** A moved viewing that overlaps the target agent's calendar. */
export interface Conflict {
  viewingId: string;
  scheduledAt: Date;
  durationMinutes: number;
  propertyTitle: string;
  clientName: string;
  /** The target agent's viewing it overlaps. */
  clashesWith: { id: string; scheduledAt: Date; propertyTitle: string };
}

/** Everything that moves with a set of roots, as read now. */
export interface Plan {
  roots: Root[];
  clientIds: string[];
  ownerIds: string[];
  propertyIds: string[];
  dealIds: string[];
  viewings: MovedViewing[];
  taskIds: string[];
  conflicts: Conflict[];
  /** Hash of every affected row and its updatedAt (stale-preview check). */
  snapshot: string;
}

export interface Counts {
  clients: number;
  owners: number;
  properties: number;
  openDeals: number;
  upcomingViewings: number;
  openTasks: number;
}

export type ConflictDecision = 'KEEP' | 'CANCEL';

/** Moved and cancelled counts, the result of a run. */
export interface MoveReport extends Counts {
  cancelledViewings: number;
}

export function countsOf(plan: Plan): Counts {
  return {
    clients: plan.clientIds.length,
    owners: plan.ownerIds.length,
    properties: plan.propertyIds.length,
    openDeals: plan.dealIds.length,
    upcomingViewings: plan.viewings.length,
    openTasks: plan.taskIds.length,
  };
}

export function totalOf(counts: Counts): number {
  return (
    counts.clients +
    counts.owners +
    counts.properties +
    counts.openDeals +
    counts.upcomingViewings +
    counts.openTasks
  );
}

export const EMPTY_REPORT: MoveReport = {
  clients: 0,
  owners: 0,
  properties: 0,
  openDeals: 0,
  upcomingViewings: 0,
  openTasks: 0,
  cancelledViewings: 0,
};

export function addReports(a: MoveReport, b: MoveReport): MoveReport {
  return {
    clients: a.clients + b.clients,
    owners: a.owners + b.owners,
    properties: a.properties + b.properties,
    openDeals: a.openDeals + b.openDeals,
    upcomingViewings: a.upcomingViewings + b.upcomingViewings,
    openTasks: a.openTasks + b.openTasks,
    cancelledViewings: a.cancelledViewings + b.cancelledViewings,
  };
}
