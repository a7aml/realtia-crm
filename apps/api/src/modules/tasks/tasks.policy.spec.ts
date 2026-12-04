import { TaskStatus } from '../../generated/prisma/client.js';
import { reminderTitle } from './task-reminders.service.js';
import { taskStatusMachine } from './task-status.machine.js';
import { tasksPolicy, type TaskViewer } from './tasks.policy.js';

const { TODO, IN_PROGRESS, DONE, CANCELLED } = TaskStatus;
const admin: TaskViewer = { userId: 'admin', scope: { kind: 'agency' } };
const agentA: TaskViewer = {
  userId: 'user-a',
  scope: { kind: 'agent', agentProfileId: 'profile-a' },
};

describe('taskStatusMachine', () => {
  it('follows tasks.md §2', () => {
    expect(taskStatusMachine.next(TODO)).toEqual([
      IN_PROGRESS,
      DONE,
      CANCELLED,
    ]);
    expect(taskStatusMachine.next(IN_PROGRESS)).toEqual([
      TODO,
      DONE,
      CANCELLED,
    ]);
    expect(taskStatusMachine.next(DONE)).toEqual([TODO]);
    expect(taskStatusMachine.next(CANCELLED)).toEqual([TODO]);
    expect(taskStatusMachine.canMove(DONE, CANCELLED)).toBe(false);
    expect(taskStatusMachine.canMove(TODO, TODO)).toBe(false);
  });

  it('records completion on done only', () => {
    const now = new Date();
    expect(taskStatusMachine.completedAt(DONE, now)).toBe(now);
    expect(taskStatusMachine.completedAt(TODO, now)).toBeNull();
    expect(taskStatusMachine.isOpen(IN_PROGRESS)).toBe(true);
    expect(taskStatusMachine.isOpen(CANCELLED)).toBe(false);
  });
});

describe('tasksPolicy', () => {
  const mine = { assignedToId: 'user-a', createdById: 'user-a' };
  const assignedByAdmin = { assignedToId: 'user-a', createdById: 'admin' };
  const others = { assignedToId: 'user-b', createdById: 'user-b' };

  it('lets agents act on tasks assigned to or created by them', () => {
    expect(tasksPolicy.canEdit(agentA, mine)).toBe(true);
    expect(tasksPolicy.canEdit(agentA, assignedByAdmin)).toBe(true);
    expect(tasksPolicy.canEdit(agentA, others)).toBe(false);
    expect(tasksPolicy.canSee(agentA, others)).toBe(false);
  });

  it('lets only the creator delete', () => {
    expect(tasksPolicy.canDelete(agentA, mine)).toBe(true);
    expect(tasksPolicy.canDelete(agentA, assignedByAdmin)).toBe(false);
  });

  it('lets admins read but never write', () => {
    expect(tasksPolicy.canSee(admin, others)).toBe(true);
    expect(tasksPolicy.canEdit(admin, others)).toBe(false);
    expect(tasksPolicy.canDelete(admin, { createdById: 'admin' })).toBe(false);
    expect(tasksPolicy.canLink(admin, { agentProfileId: 'profile-a' })).toBe(
      false,
    );
  });

  it('links only to records the agent owns', () => {
    expect(tasksPolicy.canLink(agentA, { agentProfileId: 'profile-a' })).toBe(
      true,
    );
    expect(tasksPolicy.canLink(agentA, { agentProfileId: 'profile-b' })).toBe(
      false,
    );
    expect(tasksPolicy.canLink(agentA, { agentProfileId: null })).toBe(false);
  });

  it('opens a linked record only while the agent can read it', () => {
    const link = {
      recordType: 'CLIENT' as const,
      recordAgentProfileId: 'profile-a',
      recordDeleted: false,
      sharedListing: false,
      listingAgentId: null,
      propertyTitle: null,
    };
    expect(tasksPolicy.canOpenRecord(agentA, link)).toBe(true);
    expect(
      tasksPolicy.canOpenRecord(agentA, {
        ...link,
        recordAgentProfileId: 'profile-b',
      }),
    ).toBe(false);
    expect(
      tasksPolicy.canOpenRecord(agentA, { ...link, recordDeleted: true }),
    ).toBe(false);
  });
});

describe('reminderTitle', () => {
  it('counts what is due and overdue', () => {
    expect(reminderTitle(3, 1)).toBe('You have 3 tasks due today, 1 overdue');
    expect(reminderTitle(1, 0)).toBe('You have 1 task due today');
    expect(reminderTitle(0, 2)).toBe('You have 2 overdue tasks');
    expect(reminderTitle(0, 1)).toBe('You have 1 overdue task');
  });
});
