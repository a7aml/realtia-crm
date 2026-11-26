import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ChangeViewingStatusDto,
  CreateViewingDto,
  RescheduleViewingDto,
  ViewingFeedbackDto,
} from './dto/viewing-input.dto.js';
import { ListViewingsQueryDto } from './dto/list-viewings-query.dto.js';
import {
  ViewingDto,
  ViewingListResponseDto,
} from './dto/viewing-responses.dto.js';
import { ViewingsService } from './viewings.service.js';

const ViewingId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Viewings (docs/business/viewings.md). Reads: agents (own, plus other
 * agents' viewings on their listings, redacted) and admins (all). Writes:
 * agents only; an admin gets 403 from the role guard.
 */
@ApiTags('viewings')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('viewings')
export class ViewingsController {
  constructor(private readonly viewings: ViewingsService) {}

  @Get()
  @ApiOkResponse({ type: ViewingListResponseDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListViewingsQueryDto,
  ): Promise<ViewingListResponseDto> {
    return this.viewings.list(user, query);
  }

  @Get(':id')
  @ApiOkResponse({ type: ViewingDto })
  get(
    @CurrentUser() user: AuthUser,
    @ViewingId() id: string,
  ): Promise<ViewingDto> {
    return this.viewings.get(user, id);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: ViewingDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateViewingDto,
    @ReqContext() context: RequestContext,
  ): Promise<ViewingDto> {
    return this.viewings.create(user, body, context);
  }

  @Patch(':id/reschedule')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: ViewingDto })
  reschedule(
    @CurrentUser() user: AuthUser,
    @ViewingId() id: string,
    @Body() body: RescheduleViewingDto,
    @ReqContext() context: RequestContext,
  ): Promise<ViewingDto> {
    return this.viewings.reschedule(user, id, body, context);
  }

  @Post(':id/status')
  @Roles(UserRole.AGENT)
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ViewingDto })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @ViewingId() id: string,
    @Body() body: ChangeViewingStatusDto,
    @ReqContext() context: RequestContext,
  ): Promise<ViewingDto> {
    return this.viewings.changeStatus(user, id, body, context);
  }

  @Put(':id/feedback')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: ViewingDto })
  saveFeedback(
    @CurrentUser() user: AuthUser,
    @ViewingId() id: string,
    @Body() body: ViewingFeedbackDto,
    @ReqContext() context: RequestContext,
  ): Promise<ViewingDto> {
    return this.viewings.saveFeedback(user, id, body, context);
  }
}
