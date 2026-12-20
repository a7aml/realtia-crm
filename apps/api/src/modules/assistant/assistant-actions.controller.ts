import {
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AssistantActionsService } from './assistant-actions.service.js';
import { ConversationDetailDto } from './dto/assistant.dto.js';

const ActionId = () => Param('id', new ParseUUIDPipe({ version: '4' }));

/** Confirm or Cancel a card (ai-assistant.md §4). Agents, own cards only. */
@ApiTags('assistant')
@Roles(UserRole.AGENT)
@Controller('assistant/actions')
export class AssistantActionsController {
  constructor(private readonly actions: AssistantActionsService) {}

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ConversationDetailDto })
  confirm(
    @CurrentUser() user: AuthUser,
    @ActionId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<ConversationDetailDto> {
    return this.actions.confirm(user, id, context);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ConversationDetailDto })
  cancel(
    @CurrentUser() user: AuthUser,
    @ActionId() id: string,
  ): Promise<ConversationDetailDto> {
    return this.actions.cancel(user, id);
  }
}
