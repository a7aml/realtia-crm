import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { TaskReminders } from './task-reminders.service.js';
import { TasksRepository } from './tasks.repository.js';

/** Task data and the morning reminder; shared by the API and the worker. */
@Module({
  imports: [PrismaModule, NotificationsCoreModule],
  providers: [TasksRepository, TaskReminders],
  exports: [TasksRepository, TaskReminders],
})
export class TasksCoreModule {}
