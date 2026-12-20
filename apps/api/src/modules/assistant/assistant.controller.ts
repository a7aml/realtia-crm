import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiAcceptedResponse,
  ApiOkResponse,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AssistantRateLimitGuard } from './assistant-rate-limit.guard.js';
import { AssistantService } from './assistant.service.js';
import {
  ConversationDetailDto,
  ConversationDto,
  ConversationPageDto,
  ListConversationsQueryDto,
  SendMessageDto,
} from './dto/assistant.dto.js';

const ConversationId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * The agent's AI assistant (docs/business/ai-assistant.md). Agents only;
 * each sees only their own conversations. Sending answers 202: the turn
 * runs in the worker and the socket says when it is done.
 */
@ApiTags('assistant')
@Roles(UserRole.AGENT)
@Controller('assistant/conversations')
export class AssistantController {
  constructor(private readonly assistant: AssistantService) {}

  @Get()
  @ApiOkResponse({ type: ConversationPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListConversationsQueryDto,
  ): Promise<ConversationPageDto> {
    return this.assistant.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ConversationDetailDto })
  get(
    @CurrentUser() user: AuthUser,
    @ConversationId() id: string,
  ): Promise<ConversationDetailDto> {
    return this.assistant.get(user, id);
  }

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(AssistantRateLimitGuard)
  @ApiAcceptedResponse({ type: ConversationDto })
  @ApiTooManyRequestsResponse({ description: 'Over 10 a minute or 200 a day' })
  start(
    @CurrentUser() user: AuthUser,
    @Body() body: SendMessageDto,
    @ReqContext() context: RequestContext,
  ): Promise<ConversationDto> {
    return this.assistant.start(user, body.content, context);
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseGuards(AssistantRateLimitGuard)
  @ApiAcceptedResponse({ type: ConversationDto })
  @ApiTooManyRequestsResponse({ description: 'Over 10 a minute or 200 a day' })
  send(
    @CurrentUser() user: AuthUser,
    @ConversationId() id: string,
    @Body() body: SendMessageDto,
    @ReqContext() context: RequestContext,
  ): Promise<ConversationDto> {
    return this.assistant.send(user, id, body.content, context);
  }
}
