import { TaskStatus } from '../../generated/prisma/client.js';

const { TODO, IN_PROGRESS, DONE, CANCELLED } = TaskStatus;

/** Open tasks (tasks.md §1). */
export const OPEN_STATUSES: readonly TaskStatus[] = [TODO, IN_PROGRESS];

/** The moves of tasks.md §2. Done and cancelled tasks can be reopened. */
const NEXT: Record<TaskStatus, readonly TaskStatus[]> = {
  [TODO]: [IN_PROGRESS, DONE, CANCELLED],
  [IN_PROGRESS]: [TODO, DONE, CANCELLED],
  [DONE]: [TODO],
  [CANCELLED]: [TODO],
};

export const taskStatusMachine = {
  isOpen(status: TaskStatus): boolean {
    return OPEN_STATUSES.includes(status);
  },

  next(status: TaskStatus): readonly TaskStatus[] {
    return NEXT[status];
  },

  canMove(from: TaskStatus, to: TaskStatus): boolean {
    return NEXT[from].includes(to);
  },

  /** `completedAt` after the move: set on done, cleared otherwise. */
  completedAt(to: TaskStatus, now: Date): Date | null {
    return to === DONE ? now : null;
  },
};
