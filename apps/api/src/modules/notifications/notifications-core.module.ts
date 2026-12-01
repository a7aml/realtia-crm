import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { NotificationSignals } from './notification-signals.js';
import { NotificationsService } from './notifications.service.js';

/** Creating notifications; shared by the API and the worker. */
@Module({
  imports: [PrismaModule],
  providers: [NotificationsService, NotificationSignals],
  exports: [NotificationsService, NotificationSignals],
})
export class NotificationsCoreModule {}
