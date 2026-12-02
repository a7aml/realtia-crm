import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { ConversationsRepository } from './conversations.repository.js';
import { MessageReminders } from './message-reminders.service.js';

/** Conversation data and the unread reminder; shared by API and worker. */
@Module({
  imports: [PrismaModule, NotificationsCoreModule],
  providers: [ConversationsRepository, MessageReminders],
  exports: [ConversationsRepository, MessageReminders],
})
export class MessagesCoreModule {}
