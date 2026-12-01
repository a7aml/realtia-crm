import { recordAccess } from '../access/linked-records.js';
import type { RecordScope } from '../access/record-scope.js';
import type { TaskRow } from './tasks.types.js';

/** The signed-in user, as the rules need them. */
export interface TaskViewer {
  userId: string;
  scope: RecordScope;
}

type Involved = Pick<TaskRow, 'assignedToId' | 'createdById'>;

const isAgent = (viewer: TaskViewer) => viewer.scope.kind === 'agent';

/** Who may do what with tasks (docs/business/tasks.md §3). */
export const tasksPolicy = {
  /** Agents act on tasks assigned to them or created by them. */
  isInvolved(viewer: TaskViewer, task: Involved): boolean {
    return (
      task.assignedToId === viewer.userId || task.createdById === viewer.userId
    );
  },

  /** Agents see their own tasks; admins see a record's tasks (read only). */
  canSee(viewer: TaskViewer, task: Involved): boolean {
    return !isAgent(viewer) || tasksPolicy.isInvolved(viewer, task);
  },

  /** Edit and change status: the assignee or the creator, agents only. */
  canEdit(viewer: TaskViewer, task: Involved): boolean {
    return isAgent(viewer) && tasksPolicy.isInvolved(viewer, task);
  },

  /** Delete for good: the creator only; others cancel (decisions). */
  canDelete(viewer: TaskViewer, task: Pick<TaskRow, 'createdById'>): boolean {
    return isAgent(viewer) && task.createdById === viewer.userId;
  },

  /** Agents link tasks to the records they own (§3). Admins never write. */
  canLink(
    viewer: TaskViewer,
    record: { agentProfileId: string | null },
  ): boolean {
    return (
      isAgent(viewer) && recordAccess.owns(viewer.scope, record.agentProfileId)
    );
  },

  /** Whether the linked record opens for the viewer now (§3). */
  canOpenRecord(
    viewer: TaskViewer,
    task: Pick<
      TaskRow,
      | 'recordType'
      | 'recordAgentProfileId'
      | 'recordDeleted'
      | 'sharedListing'
      | 'listingAgentId'
    >,
  ): boolean {
    if (!task.recordType || task.recordDeleted) return false;
    return recordAccess.reads(viewer.scope, {
      agentProfileId: task.recordAgentProfileId,
      sharedListing: task.recordType === 'PROPERTY' && task.sharedListing,
      listingAgentId: task.recordType === 'DEAL' ? task.listingAgentId : null,
    });
  },
};
