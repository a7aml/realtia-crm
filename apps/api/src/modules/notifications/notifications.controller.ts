import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ListNotificationsQueryDto,
  NotificationDto,
  NotificationPageDto,
  UnreadCountDto,
} from './dto/notification.dto.js';
import { NotificationsService } from './notifications.service.js';

/** The signed-in staff member's own notifications (notifications.md §4). */
@ApiTags('notifications')
// Clients and owners have a bell too (client-portal.md, owner-portal.md §4).
@Roles(UserRole.AGENT, UserRole.ADMIN, UserRole.CLIENT, UserRole.OWNER)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOkResponse({ type: NotificationPageDto })
  list(
    @Query() query: ListNotificationsQueryDto,
    @ReqContext() context: RequestContext,
  ): Promise<NotificationPageDto> {
    return this.notifications.list(
      context.actorId,
      query.unread,
      query.after ?? null,
      query.limit,
    );
  }

  @Get('unread-count')
  @ApiOkResponse({ type: UnreadCountDto })
  async unreadCount(
    @ReqContext() context: RequestContext,
  ): Promise<UnreadCountDto> {
    return { count: await this.notifications.unreadCount(context.actorId) };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: UnreadCountDto, description: 'How many were marked' })
  async readAll(
    @ReqContext() context: RequestContext,
  ): Promise<UnreadCountDto> {
    return { count: await this.notifications.markAllRead(context.actorId) };
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: NotificationDto })
  read(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @ReqContext() context: RequestContext,
  ): Promise<NotificationDto> {
    return this.notifications.markRead(context.actorId, id);
  }
}
