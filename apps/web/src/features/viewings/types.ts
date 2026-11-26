import type { SortOrder } from "@/components/list/sort-header";
import type { ViewingStatus } from "@/lib/status-colors";

// Mirrors the API's viewings contract (apps/api/src/modules/viewings/dto).
interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
}

/**
 * A viewing. Another agent's viewing on the signed-in agent's own listing
 * has `client`, `notes` and `feedback` null: time and status only.
 */
export interface Viewing {
  id: string;
  scheduledAt: string;
  endsAt: string;
  durationMinutes: number;
  status: ViewingStatus;
  isMine: boolean;
  property: { id: string; title: string; district: string | null };
  /** The booking agent (user id). */
  agent: PersonRef;
  client: PersonRef | null;
  notes: string | null;
  cancelReason: string | null;
  feedback: string | null;
  rating: number | null;
  nextStatuses: ViewingStatus[];
  canReschedule: boolean;
  canGiveFeedback: boolean;
}

export interface ViewingList {
  items: Viewing[];
  page: number;
  pageSize: number;
  total: number;
}

export interface ViewingListQuery {
  page: number;
  pageSize: number;
  order: SortOrder;
  from?: string;
  to?: string;
  status?: ViewingStatus;
  propertyId?: string;
  clientId?: string;
  /** Admin only: an agent's user id. */
  agentId?: string;
}

export interface NewViewingInput {
  clientId: string;
  propertyId: string;
  scheduledAt: string;
  durationMinutes: number;
  notes: string | null;
}

export interface RescheduleInput {
  scheduledAt: string;
  durationMinutes: number;
}

/** Agents book their own; admins only read (viewings.md §1). */
export type ViewingsMode = "agent" | "admin";

export type CalendarView = "day" | "week" | "month" | "list";

export const personName = (person: { firstName: string; lastName: string }) =>
  `${person.firstName} ${person.lastName}`;
