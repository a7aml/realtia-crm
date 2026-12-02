import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ConversationDto,
  ConversationPageDto,
  ListConversationsQueryDto,
  ListMessagesQueryDto,
  MessageDto,
  MessagePageDto,
  OpenConversationDto,
  SendMessageDto,
  UnreadCountDto,
} from './dto/messages.dto.js';
import { MessagesService } from './messages.service.js';

const Id = (name: string) => Param(name, new ParseUUIDPipe({ version: '7' }));

/**
 * Conversations between an agent and their clients and owners
 * (docs/business/messages.md). Agents and portal users; admins are refused
 * (conversations are private).
 */
@ApiTags('messages')
@Roles(UserRole.AGENT, UserRole.CLIENT, UserRole.OWNER)
@Controller()
export class MessagesController {
  constructor(private readonly messages: MessagesService) {}

  @Get('conversations')
  @ApiOkResponse({ type: ConversationPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    return this.messages.list(user, query);
  }

  @Get('conversations/unread-count')
  @ApiOkResponse({ type: UnreadCountDto })
  unreadCount(@CurrentUser() user: AuthUser): Promise<UnreadCountDto> {
    return this.messages.unreadCount(user);
  }

  /** Opens the conversation, starting it the first time. */
  @Post('conversations')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ConversationDto })
  open(
    @CurrentUser() user: AuthUser,
    @Body() body: OpenConversationDto,
    @ReqContext() context: RequestContext,
  ): Promise<ConversationDto> {
    return this.messages.open(user, body, context);
  }

  @Get('conversations/:id/messages')
  @ApiOkResponse({ type: MessagePageDto })
  messagePage(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @Query() query: ListMessagesQueryDto,
  ): Promise<MessagePageDto> {
    return this.messages.messages(user, id, query);
  }

  @Post('conversations/:id/messages')
  @ApiCreatedResponse({ type: MessageDto })
  send(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @Body() body: SendMessageDto,
  ): Promise<MessageDto> {
    return this.messages.send(user, id, body.body);
  }

  @Post('conversations/:id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  markRead(@CurrentUser() user: AuthUser, @Id('id') id: string): Promise<void> {
    return this.messages.markRead(user, id);
  }

  @Delete('messages/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  deleteMessage(
    @CurrentUser() user: AuthUser,
    @Id('id') id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.messages.deleteMessage(user, id, context);
  }
}
