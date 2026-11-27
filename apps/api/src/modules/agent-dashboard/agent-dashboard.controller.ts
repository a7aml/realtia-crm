import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import { AgentDashboardService } from './agent-dashboard.service.js';
import { AgentDashboardQueryDto } from './dto/agent-dashboard-query.dto.js';
import {
  AgentActivityDto,
  AgentPipelineDto,
  AgentSalesDto,
  AgentSummaryDto,
  DueTasksDto,
  TodayViewingsDto,
} from './dto/agent-dashboard-responses.dto.js';

/**
 * The signed-in agent's dashboard (docs/business/agent-dashboard.md).
 * Agents only; admins have /admin/dashboard.
 */
@ApiTags('agent: dashboard')
@Roles(UserRole.AGENT)
@Controller('agent/dashboard')
export class AgentDashboardController {
  constructor(private readonly dashboard: AgentDashboardService) {}

  @Get('summary')
  @ApiOkResponse({ type: AgentSummaryDto })
  summary(
    @CurrentUser() user: AuthUser,
    @Query() query: AgentDashboardQueryDto,
  ): Promise<AgentSummaryDto> {
    return this.dashboard.summary(user, query.period);
  }

  @Get('viewings/today')
  @ApiOkResponse({ type: TodayViewingsDto })
  todayViewings(@CurrentUser() user: AuthUser): Promise<TodayViewingsDto> {
    return this.dashboard.todayViewings(user);
  }

  @Get('tasks/due')
  @ApiOkResponse({ type: DueTasksDto })
  dueTasks(@CurrentUser() user: AuthUser): Promise<DueTasksDto> {
    return this.dashboard.dueTasks(user);
  }

  @Get('pipeline')
  @ApiOkResponse({ type: AgentPipelineDto })
  pipeline(@CurrentUser() user: AuthUser): Promise<AgentPipelineDto> {
    return this.dashboard.pipeline(user);
  }

  @Get('activity')
  @ApiOkResponse({ type: AgentActivityDto })
  activity(@CurrentUser() user: AuthUser): Promise<AgentActivityDto> {
    return this.dashboard.activity(user);
  }

  @Get('sales')
  @ApiOkResponse({ type: AgentSalesDto })
  sales(@CurrentUser() user: AuthUser): Promise<AgentSalesDto> {
    return this.dashboard.sales(user);
  }
}
