import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { ActivitiesService } from './activities.service.js';
import {
  ActivityDto,
  ActivityPageDto,
  CreateActivityDto,
  DeleteActivityDto,
  ListActivitiesQueryDto,
  UpdateActivityDto,
} from './dto/activity.dto.js';

const ActivityId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * The activity log on clients, owners, properties and deals
 * (docs/business/activities.md). Agents log and, for 24 hours, change
 * their own; admins read, and delete with a reason.
 */
@ApiTags('activities')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('activities')
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  @ApiOkResponse({ type: ActivityPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListActivitiesQueryDto,
  ): Promise<ActivityPageDto> {
    return this.activities.list(user, query);
  }

  @Post()
  @Roles(UserRole.AGENT)
  @ApiCreatedResponse({ type: ActivityDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateActivityDto,
    @ReqContext() context: RequestContext,
  ): Promise<ActivityDto> {
    return this.activities.create(user, body, context);
  }

  @Patch(':id')
  @Roles(UserRole.AGENT)
  @ApiOkResponse({ type: ActivityDto })
  update(
    @CurrentUser() user: AuthUser,
    @ActivityId() id: string,
    @Body() body: UpdateActivityDto,
    @ReqContext() context: RequestContext,
  ): Promise<ActivityDto> {
    return this.activities.update(user, id, body, context);
  }

  /** An admin sends `{ reason }`; an agent sends nothing. */
  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: AuthUser,
    @ActivityId() id: string,
    @Body() body: DeleteActivityDto,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.activities.remove(user, id, body, context);
  }
}
