import { Injectable } from '@nestjs/common';
import { NotificationType } from '../../generated/prisma/client.js';
import { localDateAt, todayRange } from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { TasksRepository } from './tasks.repository.js';

const plural = (count: number, word: string) =>
  `${count} ${word}${count === 1 ? '' : 's'}`;

/** "You have 3 tasks due today, 1 overdue" (tasks.md §5). */
export function reminderTitle(dueToday: number, overdue: number): string {
  if (dueToday === 0) return `You have ${plural(overdue, 'overdue task')}`;
  const due = `You have ${plural(dueToday, 'task')} due today`;
  return overdue > 0 ? `${due}, ${overdue} overdue` : due;
}

/**
 * The morning reminder (tasks.md §5): one notification per agent with
 * open tasks due today or overdue. The day is in the dedupe key, so a
 * retried job notifies once.
 */
@Injectable()
export class TaskReminders {
  constructor(
    private readonly tasks: TasksRepository,
    private readonly notifications: NotificationsService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
  ) {}

  /** The number of agents reminded. */
  async run(now: Date): Promise<number> {
    const { timeZone } = this.config.agency;
    const today = todayRange(now, timeZone);
    const { year, month, day } = localDateAt(now, timeZone);
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const rows = await this.tasks.dueCounts(today.start, today.end);
    for (const row of rows) {
      await this.transactions.run((tx) =>
        this.notifications.notify(tx, {
          userId: row.userId,
          actorId: null,
          type: NotificationType.TASK_DUE,
          title: reminderTitle(row.dueToday, row.overdue),
          link: '/tasks',
          dedupeKey: `task-reminder:${date}`,
        }),
      );
    }
    return rows.length;
  }
}
