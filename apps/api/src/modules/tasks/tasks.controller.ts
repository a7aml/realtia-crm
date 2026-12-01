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
import {
  ChangeTaskStatusDto,
  CreateTaskDto,
  ListTasksQueryDto,
  TaskDto,
  TaskPageDto,
  UpdateTaskDto,
} from './dto/task.dto.js';
import { TasksService } from './tasks.service.js';

const TaskId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/**
 * Tasks (docs/business/tasks.md). Agents manage their own; admins read
 * a record's tasks on its page, and every admin write is refused.
 */
@ApiTags('tasks')
@Roles(UserRole.AGENT)
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  @Get()
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiOkResponse({ type: TaskPageDto })
  list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListTasksQueryDto,
  ): Promise<TaskPageDto> {
    return this.tasks.list(user, query);
  }

  @Post()
  @ApiCreatedResponse({ type: TaskDto })
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateTaskDto,
    @ReqContext() context: RequestContext,
  ): Promise<TaskDto> {
    return this.tasks.create(user, body, context);
  }

  @Patch(':id')
  @ApiOkResponse({ type: TaskDto })
  update(
    @CurrentUser() user: AuthUser,
    @TaskId() id: string,
    @Body() body: UpdateTaskDto,
    @ReqContext() context: RequestContext,
  ): Promise<TaskDto> {
    return this.tasks.update(user, id, body, context);
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: TaskDto })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @TaskId() id: string,
    @Body() body: ChangeTaskStatusDto,
    @ReqContext() context: RequestContext,
  ): Promise<TaskDto> {
    return this.tasks.changeStatus(user, id, body, context);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: AuthUser,
    @TaskId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.tasks.remove(user, id, context);
  }
}
