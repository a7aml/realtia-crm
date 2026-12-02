import { Injectable } from '@nestjs/common';
import { NotificationType } from '../../generated/prisma/client.js';
import { localDateAt } from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ConversationsRepository } from './conversations.repository.js';
import {
  UNREAD_REMINDER_AFTER_MINUTES,
  UNREAD_REMINDER_LOOKBACK_HOURS,
} from './messages.types.js';

const MINUTE_MS = 60_000;

/**
 * messages.md §4: a message still unread an hour after it was sent earns
 * its recipient one bell notification, at most once per conversation per
 * day (the day is in the dedupe key, so reruns notify once).
 */
@Injectable()
export class MessageReminders {
  constructor(
    private readonly conversations: ConversationsRepository,
    private readonly notifications: NotificationsService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
  ) {}

  /** The number of reminders considered (each stored at most once a day). */
  async run(now: Date): Promise<number> {
    const olderThan = new Date(
      now.getTime() - UNREAD_REMINDER_AFTER_MINUTES * MINUTE_MS,
    );
    const since = new Date(
      now.getTime() - UNREAD_REMINDER_LOOKBACK_HOURS * 60 * MINUTE_MS,
    );
    const { year, month, day } = localDateAt(now, this.config.agency.timeZone);
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const rows = await this.conversations.unreadReminders(olderThan, since);
    for (const row of rows) {
      await this.transactions.run((tx) =>
        this.notifications.notify(tx, {
          userId: row.userId,
          actorId: null,
          type: NotificationType.MESSAGE_RECEIVED,
          title: `Unread message from ${row.senderName}`,
          // Agents and portal users both read messages at /messages.
          link: `/messages?c=${row.conversationId}`,
          dedupeKey: `message-unread:${row.conversationId}:${date}`,
        }),
      );
    }
    return rows.length;
  }
}
