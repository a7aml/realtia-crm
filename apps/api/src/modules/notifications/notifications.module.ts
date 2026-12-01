import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { UsersModule } from '../users/users.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsCoreModule } from './notifications-core.module.js';
import { NotificationsGateway } from './notifications.gateway.js';

/** The API side: routes and the live socket (not in the worker). */
@Module({
  imports: [NotificationsCoreModule, AuthModule, UsersModule],
  controllers: [NotificationsController],
  providers: [NotificationsGateway],
})
export class NotificationsModule {}
