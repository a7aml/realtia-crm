import { ActivityType } from '../../generated/prisma/client.js';
import { recordAccess } from '../access/linked-records.js';
import type { RecordScope } from '../access/record-scope.js';
import { type ActivityRow, EDIT_WINDOW_HOURS } from './activities.types.js';

const HOUR_MS = 3_600_000;

/** The signed-in user, as the rules need them. */
export interface ActivityViewer {
  userId: string;
  scope: RecordScope;
}

type Authored = Pick<ActivityRow, 'createdById' | 'createdAt'>;

const isAgent = (viewer: ActivityViewer) => viewer.scope.kind === 'agent';

/** Who may do what with activities (docs/business/activities.md §2). */
export const activitiesPolicy = {
  /** Agents see the activities of records they own; admins all of them. */
  canSee(
    viewer: ActivityViewer,
    record: { agentProfileId: string | null; deleted: boolean },
  ): boolean {
    return (
      !record.deleted && recordAccess.owns(viewer.scope, record.agentProfileId)
    );
  },

  /** Agents log on records they own; admins never log (decisions). */
  canLog(
    viewer: ActivityViewer,
    record: { agentProfileId: string | null; deleted: boolean },
  ): boolean {
    return isAgent(viewer) && activitiesPolicy.canSee(viewer, record);
  },

  /** The end of the 24-hour window for its author. */
  editableUntil(activity: Pick<ActivityRow, 'createdAt'>): Date {
    return new Date(activity.createdAt.getTime() + EDIT_WINDOW_HOURS * HOUR_MS);
  },

  isAuthorInWindow(viewer: ActivityViewer, activity: Authored, now: Date) {
    return (
      isAgent(viewer) &&
      activity.createdById === viewer.userId &&
      now.getTime() < activitiesPolicy.editableUntil(activity).getTime()
    );
  },

  /** Its author, for 24 hours. */
  canEdit(viewer: ActivityViewer, activity: Authored, now: Date): boolean {
    return activitiesPolicy.isAuthorInWindow(viewer, activity, now);
  },

  /** Its author for 24 hours; an admin at any time, with a reason. */
  canDelete(viewer: ActivityViewer, activity: Authored, now: Date): boolean {
    return (
      viewer.scope.kind === 'agency' ||
      activitiesPolicy.isAuthorInWindow(viewer, activity, now)
    );
  },

  /** §1: a Note says something; other types may be a bare log entry. */
  needsBody(type: ActivityType): boolean {
    return type === ActivityType.NOTE;
  },
};
