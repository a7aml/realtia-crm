import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AccessModule } from '../access/access.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { NotificationsCoreModule } from '../notifications/notifications-core.module.js';
import { MessagesController } from './messages.controller.js';
import { MessagesCoreModule } from './messages-core.module.js';
import { MessagesService } from './messages.service.js';

@Module({
  imports: [
    PrismaModule,
    AccessModule,
    AuditModule,
    NotificationsCoreModule,
    MessagesCoreModule,
  ],
  controllers: [MessagesController],
  providers: [MessagesService],
})
export class MessagesModule {}
