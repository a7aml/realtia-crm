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
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { AuthRateLimit } from '../../common/rate-limit/auth-rate-limit.decorator.js';
import { AgentsService } from './agents.service.js';
import {
  CreateAgentDto,
  ResetAgentPasswordDto,
  UpdateAgentDto,
} from './dto/agent-input.dto.js';
import {
  AgentDetailDto,
  AgentListResponseDto,
  AgentWithPasswordDto,
  OpenRecordsDto,
  TemporaryPasswordDto,
} from './dto/agent-responses.dto.js';
import { ListAgentsQueryDto } from './dto/list-agents-query.dto.js';

const AgentId = () => Param('id', new ParseUUIDPipe({ version: '7' }));

/** Admin-only agents management (docs/business/admin.md §3). */
@ApiTags('admin: agents')
@Roles(UserRole.ADMIN)
@Controller('admin/agents')
export class AgentsController {
  constructor(private readonly agents: AgentsService) {}

  @Get()
  @ApiOkResponse({ type: AgentListResponseDto })
  list(@Query() query: ListAgentsQueryDto): Promise<AgentListResponseDto> {
    return this.agents.list(query);
  }

  /** Rate-limited: it issues a password. The password is in this response only. */
  @Post()
  @AuthRateLimit()
  @ApiCreatedResponse({ type: AgentWithPasswordDto })
  create(
    @Body() body: CreateAgentDto,
    @ReqContext() context: RequestContext,
  ): Promise<AgentWithPasswordDto> {
    return this.agents.create(body, context);
  }

  @Get(':id')
  @ApiOkResponse({ type: AgentDetailDto })
  get(@AgentId() id: string): Promise<AgentDetailDto> {
    return this.agents.get(id);
  }

  @Patch(':id')
  @ApiOkResponse({ type: AgentDetailDto })
  update(
    @AgentId() id: string,
    @Body() body: UpdateAgentDto,
    @ReqContext() context: RequestContext,
  ): Promise<AgentDetailDto> {
    return this.agents.update(id, body, context);
  }

  @Post(':id/reset-password')
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: TemporaryPasswordDto })
  resetPassword(
    @AgentId() id: string,
    @Body() body: ResetAgentPasswordDto,
    @ReqContext() context: RequestContext,
  ): Promise<TemporaryPasswordDto> {
    return this.agents.resetPassword(id, body.temporaryPassword, context);
  }

  /** Counts shown in the suspend confirmation dialog. */
  @Get(':id/open-records')
  @ApiOkResponse({ type: OpenRecordsDto })
  openRecords(@AgentId() id: string): Promise<OpenRecordsDto> {
    return this.agents.openRecords(id);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AgentDetailDto })
  suspend(
    @AgentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<AgentDetailDto> {
    return this.agents.suspend(id, context);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AgentDetailDto })
  reactivate(
    @AgentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<AgentDetailDto> {
    return this.agents.reactivate(id, context);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  delete(
    @AgentId() id: string,
    @ReqContext() context: RequestContext,
  ): Promise<void> {
    return this.agents.delete(id, context);
  }
}
